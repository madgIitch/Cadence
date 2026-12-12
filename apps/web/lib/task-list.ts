import { Task, loadFromDifficulty, planTasks, type CciResult, type PlannedItem } from "@cadence/shared";

/**
 * CCI fijo `peak` para ordenar la lista. TODO(CAD-004): sustituir por el CCI del escenario del simulador.
 */
export const FIXED_CCI: Pick<CciResult, "cci" | "state" | "recommendedBlockMin"> = { cci: 100, state: "peak", recommendedBlockMin: 45 };

export type TaskEdit = Partial<{ title: string; subject: string; difficulty: number; durationMin: number; urgent: boolean; deadline: string | null }>;

/**
 * Aplica una edición a una tarea guardada: cambiar la dificultad recalcula `cognitiveLoad`; `deadline: null` la quita.
 * Lanza el error de Zod (que nombra el campo) si el resultado no es una `Task` válida.
 */
export function applyTaskEdit(task: Task, edit: TaskEdit, nowIso: string): Task {
  const { deadline, ...rest } = edit;
  const next: Record<string, unknown> = { ...task, ...rest, updatedAt: nowIso };
  if (edit.difficulty !== undefined) next.cognitiveLoad = loadFromDifficulty(edit.difficulty);
  if (deadline === null) delete next.deadline;
  else if (deadline !== undefined) next.deadline = deadline;
  return Task.parse(next);
}

export type PlannedTask = { task: Task; item: PlannedItem };

/** Tareas pendientes en el orden que calcula `planTasks`. No hay orden manual guardado. */
export function orderedTasks(tasks: Task[], nowIso: string): PlannedTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return planTasks(tasks, FIXED_CCI, nowIso).items.map((item) => ({ task: byId.get(item.taskId)!, item }));
}

/** Tareas ya hechas o saltadas: no entran en el plan pero se siguen mostrando. */
export const finishedTasks = (tasks: Task[]) => tasks.filter((t) => t.status === "done" || t.status === "skipped");
