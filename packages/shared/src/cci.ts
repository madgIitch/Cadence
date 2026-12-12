import { z } from "zod";
import { BiometricReading } from "./schemas";

/**
 * Motor determinista del Índice de Capacidad Cognitiva (CCI, 0–100).
 *
 * IMPORTANTE: el CCI es una heurística orientativa para organizar el estudio. No es una escala validada
 * clínicamente ni un dispositivo médico. Cada constante indica si tiene respaldo en la literatura o si es
 * heurística propia; cambiar cualquiera exige subir `CCI_MODEL_VERSION` y regenerar los fixtures.
 */

/** Versión de los parámetros del modelo. Los fixtures de `fixtures/cci-scenarios.json` están ligados a ella. */
export const CCI_MODEL_VERSION = "heuristic-1";

export type EnergyState = "peak" | "maintenance" | "recovery";
export type EnergyZone = "green" | "amber" | "red";

/**
 * Línea base por defecto mientras no hay una personal (CAD-005).
 * - HRV 42 ms: media agrupada de RMSSD a corto plazo en adultos sanos (Nunan et al. 2010; DE 15, rango 19–75;
 *   varía con edad, sexo y dispositivo, de ahí que la puntuación sea un ratio contra la línea base).
 * - Pulso 65 bpm: HEURÍSTICA propia, dentro del rango habitual de 60–100 bpm. La lectura trae `heartRateBpm`,
 *   que se usa como proxy del pulso en reposo.
 */
export const DEFAULT_BASELINE = { hrvRmssdMs: 42, restingHeartRateBpm: 65 } as const;

/** Pesos de cada señal. HEURÍSTICA propia, sin fuente; el movimiento pesa poco porque la evidencia de sus efectos agudos es pequeña. */
export const CCI_WEIGHTS = { hrv: 0.4, heartRate: 0.25, sleep: 0.25, movement: 0.1 } as const;

/** Rampas lineales (0 → 100). */
export const CCI_RAMPS = {
  /** HEURÍSTICA: ratio HRV/baseline, 0 puntos en 0.5× y 100 puntos en 1.2×. */
  hrvRatio: { zero: 0.5, full: 1.2 },
  /** HEURÍSTICA: bpm por encima de la línea base, 100 puntos en 0 y 0 puntos en +30. */
  heartRateDelta: { full: 0, zero: 30 },
  /**
   * Sueño en minutos. 420 = 7 h, recomendación para adultos de 18 a 60 años (consenso AASM/SRS 2015).
   * 240 = 4 h, la dosis más baja estudiada con déficits cognitivos dosis-dependientes (Van Dongen et al. 2003).
   * La interpolación lineal entre ambos es HEURÍSTICA.
   */
  sleepMinutes: { zero: 240, full: 420 },
  /** HEURÍSTICA: `movementLevel` (0–1) como proxy inverso del sedentarismo; 100 puntos a partir de 0.3. La OMS (2020) no fija umbrales. */
  movementLevel: { zero: 0, full: 0.3 },
} as const;

/** Umbrales de zona. HEURÍSTICA propia; coinciden en orden de magnitud con zonas comerciales (WHOOP 34/67, Oura 70), que no son clínicas. */
export const ZONE_THRESHOLDS = { peak: 70, maintenance: 40 } as const;

/** Duración recomendada de bloque por estado. HEURÍSTICA: no hay evidencia de que 25 o 45 min sean especiales. */
export const BLOCK_MINUTES = { peak: 45, maintenance: 25, recovery: 0 } as const;

/** Bajo este CCI, la recuperación propone respiración guiada en lugar de descanso. HEURÍSTICA. */
export const GUIDED_BREATHING_BELOW = 20;

export const Baseline = z.object({
  hrvRmssdMs: z.number().positive(),
  restingHeartRateBpm: z.number().min(30).max(220),
});
export type Baseline = z.infer<typeof Baseline>;

export type CciOptions = { baseline?: Baseline };

export type CciComponents = {
  hrv: number;
  heartRate: number;
  /** Ausente si la lectura no trae `sleepMinutes`. */
  sleep?: number;
  movement: number;
};

export type CciResult = {
  modelVersion: typeof CCI_MODEL_VERSION;
  cci: number;
  state: EnergyState;
  zone: EnergyZone;
  recommendedBlockMin: 45 | 25 | 0;
  components: CciComponents;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Rampa lineal acotada: 0 en `zero`, 100 en `full` (admite `full < zero`). */
function ramp(x: number, { zero, full }: { zero: number; full: number }): number {
  return clamp01((x - zero) / (full - zero)) * 100;
}

export function stateForCci(cci: number): EnergyState {
  if (cci >= ZONE_THRESHOLDS.peak) return "peak";
  if (cci >= ZONE_THRESHOLDS.maintenance) return "maintenance";
  return "recovery";
}

const ZONE_BY_STATE: Record<EnergyState, EnergyZone> = { peak: "green", maintenance: "amber", recovery: "red" };

/** Calcula el CCI de una lectura biométrica. Lanza un `ZodError` con la ruta del campo si la lectura o la línea base no son válidas. */
export function computeCci(reading: unknown, options: CciOptions = {}): CciResult {
  const parsed = BiometricReading.parse(reading);
  const baseline = Baseline.parse(options.baseline ?? DEFAULT_BASELINE);

  const components: CciComponents = {
    hrv: ramp(parsed.hrvRmssdMs / baseline.hrvRmssdMs, CCI_RAMPS.hrvRatio),
    heartRate: ramp(parsed.heartRateBpm - baseline.restingHeartRateBpm, CCI_RAMPS.heartRateDelta),
    movement: ramp(parsed.movementLevel, CCI_RAMPS.movementLevel),
  };
  if (parsed.sleepMinutes !== undefined) components.sleep = ramp(parsed.sleepMinutes, CCI_RAMPS.sleepMinutes);

  const parts: [number, number][] = [
    [components.hrv, CCI_WEIGHTS.hrv],
    [components.heartRate, CCI_WEIGHTS.heartRate],
    [components.movement, CCI_WEIGHTS.movement],
  ];
  if (components.sleep !== undefined) parts.push([components.sleep, CCI_WEIGHTS.sleep]);

  const totalWeight = parts.reduce((sum, [, w]) => sum + w, 0);
  const weighted = parts.reduce((sum, [score, w]) => sum + score * w, 0) / totalWeight;
  const cci = Math.min(100, Math.max(0, Math.round(weighted)));

  const state = stateForCci(cci);
  return {
    modelVersion: CCI_MODEL_VERSION,
    cci,
    state,
    zone: ZONE_BY_STATE[state],
    recommendedBlockMin: BLOCK_MINUTES[state],
    components,
  };
}
