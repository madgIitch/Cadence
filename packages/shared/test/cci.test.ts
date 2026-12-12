import { describe, expect, it } from "vitest";
import { BLOCK_MINUTES, CCI_MODEL_VERSION, DEFAULT_BASELINE, ZONE_THRESHOLDS, computeCci, stateForCci } from "../src";

const base = { id: "r1", capturedAt: "2026-12-14T09:00:00Z", source: "simulator" as const, hrvRmssdMs: 42, heartRateBpm: 65, sleepMinutes: 420, movementLevel: 0.3 };
const cci = (patch: Record<string, unknown> = {}, options?: Parameters<typeof computeCci>[1]) => computeCci({ ...base, ...patch }, options);

describe("computeCci · componentes", () => {
  it("una lectura igual a la línea base con sueño y movimiento plenos puntúa HRV 71.4 y pulso 100", () => {
    const { components } = cci();
    expect(components.hrv).toBeCloseTo(((42 / 42 - 0.5) / 0.7) * 100, 6);
    expect(components.heartRate).toBe(100);
    expect(components.sleep).toBe(100);
    expect(components.movement).toBe(100);
  });

  it.each([
    ["ratio 0.5 → 0", 21, 0],
    ["ratio 1.2 → 100", 50.4, 100],
    ["ratio muy alto se acota a 100", 200, 100],
    ["ratio muy bajo se acota a 0", 1, 0],
  ])("HRV: %s", (_n, hrv, expected) => {
    expect(cci({ hrvRmssdMs: hrv }).components.hrv).toBeCloseTo(expected, 6);
  });

  it.each([
    ["pulso en la línea base → 100", 65, 100],
    ["pulso bajo la línea base → 100", 50, 100],
    ["+15 bpm → 50", 80, 50],
    ["+30 bpm → 0", 95, 0],
    ["+60 bpm se acota a 0", 125, 0],
  ])("pulso: %s", (_n, bpm, expected) => {
    expect(cci({ heartRateBpm: bpm }).components.heartRate).toBeCloseTo(expected, 6);
  });

  it.each([
    ["240 min → 0", 240, 0],
    ["330 min → 50", 330, 50],
    ["420 min → 100", 420, 100],
    ["0 min se acota a 0", 0, 0],
    ["600 min se acota a 100", 600, 100],
  ])("sueño: %s", (_n, minutes, expected) => {
    expect(cci({ sleepMinutes: minutes }).components.sleep).toBeCloseTo(expected, 6);
  });

  it.each([
    ["0 → 0", 0, 0],
    ["0.15 → 50", 0.15, 50],
    ["0.3 → 100", 0.3, 100],
    ["1 se acota a 100", 1, 100],
  ])("movimiento: %s", (_n, level, expected) => {
    expect(cci({ movementLevel: level }).components.movement).toBeCloseTo(expected, 6);
  });
});

describe("computeCci · pesos, línea base y resultado", () => {
  it("devuelve un entero entre 0 y 100, la versión del modelo y los pesos 0.4/0.25/0.25/0.1", () => {
    const result = cci({ hrvRmssdMs: 42, heartRateBpm: 80, sleepMinutes: 330, movementLevel: 0.15 });
    // 0.4·71.43 + 0.25·50 + 0.25·50 + 0.1·50 = 58.57
    expect(result.cci).toBe(59);
    expect(Number.isInteger(result.cci)).toBe(true);
    expect(result.modelVersion).toBe(CCI_MODEL_VERSION);
  });

  it("el máximo teórico es 100 y el mínimo 0", () => {
    expect(cci({ hrvRmssdMs: 200, heartRateBpm: 30, sleepMinutes: 480, movementLevel: 1 }).cci).toBe(100);
    expect(cci({ hrvRmssdMs: 1, heartRateBpm: 220, sleepMinutes: 0, movementLevel: 0 }).cci).toBe(0);
  });

  it("sin sleepMinutes renormaliza los pesos restantes", () => {
    const noSleep = Object.fromEntries(Object.entries(base).filter(([k]) => k !== "sleepMinutes"));
    const result = computeCci({ ...noSleep, heartRateBpm: 80, movementLevel: 0.15 });
    expect(result.components.sleep).toBeUndefined();
    // (0.4·71.43 + 0.25·50 + 0.1·50) / 0.75 = 61.43
    expect(result.cci).toBe(61);
  });

  it("usa la línea base indicada en lugar de la de por defecto", () => {
    const reading = { hrvRmssdMs: 42 };
    const byDefault = cci(reading).components;
    const personal = cci(reading, { baseline: { hrvRmssdMs: 84, restingHeartRateBpm: 65 } }).components;
    expect(byDefault.hrv).toBeGreaterThan(personal.hrv);
    expect(personal.hrv).toBe(0);
    expect(DEFAULT_BASELINE).toEqual({ hrvRmssdMs: 42, restingHeartRateBpm: 65 });
  });
});

describe("computeCci · zonas", () => {
  const { peak, maintenance } = ZONE_THRESHOLDS;
  it.each([
    [0, "recovery", "red", 0],
    [maintenance - 1, "recovery", "red", 0],
    [maintenance, "maintenance", "amber", 25],
    [peak - 1, "maintenance", "amber", 25],
    [peak, "peak", "green", 45],
    [100, "peak", "green", 45],
  ] as const)("CCI %i → %s/%s/%i min", (value, state, _zone, block) => {
    expect(stateForCci(value)).toBe(state);
    expect(BLOCK_MINUTES[state]).toBe(block);
  });

  it("los bordes de zona salen de las constantes exportadas", () => {
    expect([ZONE_THRESHOLDS.maintenance, ZONE_THRESHOLDS.peak]).toEqual([40, 70]);
    expect(stateForCci(ZONE_THRESHOLDS.peak - 1)).not.toBe("peak");
    expect(stateForCci(ZONE_THRESHOLDS.maintenance - 1)).toBe("recovery");
  });

  it("computeCci asigna estado, zona y bloque coherentes", () => {
    const high = cci({ hrvRmssdMs: 100, sleepMinutes: 480 });
    expect([high.state, high.zone, high.recommendedBlockMin]).toEqual(["peak", "green", 45]);
    const low = cci({ hrvRmssdMs: 10, heartRateBpm: 120, sleepMinutes: 100, movementLevel: 0 });
    expect([low.state, low.zone, low.recommendedBlockMin]).toEqual(["recovery", "red", 0]);
  });
});

describe("computeCci · errores", () => {
  it("rechaza una lectura inválida nombrando el campo", () => {
    expect(() => cci({ heartRateBpm: 29 })).toThrowError(/heartRateBpm/);
    expect(() => cci({ movementLevel: 2 })).toThrowError(/movementLevel/);
    expect(() => computeCci({})).toThrowError(/hrvRmssdMs/);
  });

  it.each([
    ["HRV 0", { hrvRmssdMs: 0, restingHeartRateBpm: 65 }, /hrvRmssdMs/],
    ["pulso 29", { hrvRmssdMs: 42, restingHeartRateBpm: 29 }, /restingHeartRateBpm/],
    ["pulso 221", { hrvRmssdMs: 42, restingHeartRateBpm: 221 }, /restingHeartRateBpm/],
  ])("rechaza una línea base fuera de rango (%s)", (_n, baseline, pattern) => {
    expect(() => cci({}, { baseline })).toThrowError(pattern);
  });
});

describe("computeCci · propiedades", () => {
  const readings = [
    { hrvRmssdMs: 20, heartRateBpm: 90, sleepMinutes: 200, movementLevel: 0.05 },
    { hrvRmssdMs: 42, heartRateBpm: 65, sleepMinutes: 420, movementLevel: 0.3 },
    { hrvRmssdMs: 70, heartRateBpm: 55, sleepMinutes: 500, movementLevel: 0.6 },
  ];

  it("es determinista y no muta la entrada", () => {
    for (const r of readings) {
      const input = Object.freeze({ ...base, ...r });
      expect(computeCci(input)).toEqual(computeCci(input));
    }
  });

  it("más HRV o más sueño nunca baja el CCI; más pulso nunca lo sube", () => {
    for (const r of readings) {
      for (let step = 0; step < 30; step++) {
        const hrv = r.hrvRmssdMs + step * 3;
        expect(cci({ ...r, hrvRmssdMs: hrv + 3 }).cci).toBeGreaterThanOrEqual(cci({ ...r, hrvRmssdMs: hrv }).cci);
        const sleep = r.sleepMinutes + step * 20;
        expect(cci({ ...r, sleepMinutes: sleep + 20 }).cci).toBeGreaterThanOrEqual(cci({ ...r, sleepMinutes: sleep }).cci);
        const hr = Math.min(r.heartRateBpm + step * 3, 217);
        expect(cci({ ...r, heartRateBpm: hr + 3 }).cci).toBeLessThanOrEqual(cci({ ...r, heartRateBpm: hr }).cci);
        const move = Math.min(r.movementLevel + step * 0.03, 0.97);
        expect(cci({ ...r, movementLevel: move + 0.03 }).cci).toBeGreaterThanOrEqual(cci({ ...r, movementLevel: move }).cci);
      }
    }
  });
});
