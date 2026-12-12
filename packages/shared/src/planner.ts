import { z } from "zod";
import { BLOCK_MINUTES, GUIDED_BREATHING_BELOW, type CciResult, type EnergyState } from "./cci";
import { Task, type CognitiveLoad } from "./schemas";

/** Constante de la urgencia hiperbólica, en horas. HEURÍSTICA propia; la forma sigue la Temporal Motivation Theory (Steel 2007). */
export const URGENCY_HALF_LIFE_HOURS = 48;
/** Una tarea es `urgent` si vence en 24 h o menos (o ya venció). HEURÍSTICA propia. */
export const URGENT_WITHIN_HOURS = 24;

/** Peso de cada carga cognitiva al ordenar. HEURÍSTICA propia. En `maintenance` se invierte la preferencia: lo mecánico primero. */
export const LOAD_WEIGHTS = {
  peak: { high: 1, medium: 0.6, mechanical: 0.3 },
  maintenance: { medium: 0.8, mechanical: 1 },
} as const;

export type RecoveryAction = { action: "guided_breathing"; minutes: 5 } | { action: "rest"; minutes: 15 };

export type PlannedItem = {
  taskId: string;
  /** Posición en el plan, empezando en 1. */
  order: number;
  /** Aplazada: no se planifica un bloque ahora, pero sigue pendiente. */
  deferred: boolean;
  /** Marcada urgente por el estudiante, o vence en 24 h o menos (o ya venció). */
  urgent: boolean;
  /** Minutos del bloque: `min(durationMin, recommendedBlockMin)`, o 0 si está aplazada. */
  blockMin: number;
};

export type Plan = {
  state: EnergyState;
  recommendedBlockMin: 45 | 25 | 0;
  items: PlannedItem[];
  /** Solo en `recovery`. */
  recovery?: RecoveryAction;
};

const NowIso = z.iso.datetime({ error: "nowIso debe ser una fecha-hora ISO-8601 UTC válida" });
const CciInput = z.object({
  cci: z.number().int().min(0).max(100),
  state: z.enum(["peak", "maintenance", "recovery"]),
  recommendedBlockMin: z.union([z.literal(45), z.literal(25), z.literal(0)]),
});

/** Urgencia 0–1: sin deadline 0; vencida 1; en otro caso `1 / (1 + horasRestantes / 48)`. */
export function urgency(hoursLeft: number | undefined): number {
  if (hoursLeft === undefined) return 0;
  if (hoursLeft <= 0) return 1;
  return 1 / (1 + hoursLeft / URGENCY_HALF_LIFE_HOURS);
}

type Scored = { task: Task; hoursLeft: number | undefined; urgency: number; priority: number };

function byPriority(a: Scored, b: Scored): number {
  return (
    b.priority - a.priority ||
    b.urgency - a.urgency ||
    Date.parse(a.task.createdAt) - Date.parse(b.task.createdAt) ||
    (a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0)
  );
}

function byUrgency(a: Scored, b: Scored): number {
  return byPriority({ ...a, priority: a.urgency }, { ...b, priority: b.urgency });
}

/**
 * Ordena las tareas pendientes (`todo`, `in_progress`) según el estado de energía. Función pura:
 * el instante actual entra por `nowIso`, no muta sus argumentos y devuelve siempre lo mismo para la misma entrada.
 * Lanza un error que nombra el campo si las tareas, el CCI o `nowIso` no son válidos o si hay ids duplicados.
 */
export function planTasks(tasks: unknown, cci: Pick<CciResult, "cci" | "state" | "recommendedBlockMin">, nowIso: string): Plan {
  const parsedTasks = z.array(Task).parse(tasks);
  const energy = CciInput.parse(cci);
  const now = Date.parse(NowIso.parse(nowIso));

  const seen = new Set<string>();
  for (const task of parsedTasks) {
    if (seen.has(task.id)) throw new Error(`tasks: id de tarea duplicado "${task.id}"`);
    seen.add(task.id);
  }

  const pending = parsedTasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const score = (task: Task, weight: number): Scored => {
    const hoursLeft = task.deadline === undefined ? undefined : (Date.parse(task.deadline) - now) / 3_600_000;
    // Una tarea marcada urgente sin deadline cuenta como urgencia máxima.
    const u = task.urgent === true && hoursLeft === undefined ? 1 : urgency(hoursLeft);
    return { task, hoursLeft, urgency: u, priority: 0.5 * weight + 0.5 * u };
  };
  const toItem = (s: Scored, order: number, deferred: boolean): PlannedItem => ({
    taskId: s.task.id,
    order,
    deferred,
    urgent: s.task.urgent === true || (s.hoursLeft !== undefined && s.hoursLeft <= URGENT_WITHIN_HOURS),
    blockMin: deferred ? 0 : Math.min(s.task.durationMin, energy.recommendedBlockMin),
  });

  const plan = (ordered: { s: Scored; deferred: boolean }[]): PlannedItem[] => ordered.map(({ s, deferred }, i) => toItem(s, i + 1, deferred));

  if (energy.state === "peak") {
    const scored = pending.map((t) => score(t, LOAD_WEIGHTS.peak[t.cognitiveLoad as CognitiveLoad])).sort(byPriority);
    return { state: "peak", recommendedBlockMin: BLOCK_MINUTES.peak, items: plan(scored.map((s) => ({ s, deferred: false }))) };
  }

  if (energy.state === "maintenance") {
    const light = pending
      .filter((t) => t.cognitiveLoad !== "high")
      .map((t) => score(t, LOAD_WEIGHTS.maintenance[t.cognitiveLoad as "medium" | "mechanical"]))
      .sort(byPriority);
    const heavy = pending
      .filter((t) => t.cognitiveLoad === "high")
      .map((t) => score(t, 0))
      .sort(byUrgency);
    return {
      state: "maintenance",
      recommendedBlockMin: BLOCK_MINUTES.maintenance,
      items: plan([...light.map((s) => ({ s, deferred: false })), ...heavy.map((s) => ({ s, deferred: true }))]),
    };
  }

  const all = pending.map((t) => score(t, 0)).sort(byUrgency);
  const recovery: RecoveryAction = energy.cci < GUIDED_BREATHING_BELOW ? { action: "guided_breathing", minutes: 5 } : { action: "rest", minutes: 15 };
  return { state: "recovery", recommendedBlockMin: BLOCK_MINUTES.recovery, items: plan(all.map((s) => ({ s, deferred: true }))), recovery };
}
