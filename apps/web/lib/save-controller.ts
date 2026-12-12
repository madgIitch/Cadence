import { draftToTask } from "@cadence/shared";
import { rowToDraft, saveBlocker, type DraftRow } from "./drafts";
import type { TaskRepository } from "./task-repository";

export type SaveResult = { status: "saved"; count: number } | { status: "ignored" } | { status: "blocked"; reason: string } | { status: "error"; message: string };

/**
 * Guarda los borradores con un único `saveMany` (un `writeBatch` en Firestore). Ignora una segunda llamada
 * mientras hay una en curso. Si falla, no toca los borradores: quien llama los conserva y puede reintentar.
 */
export function createSaveController(deps: { repo: TaskRepository; newId: () => string; nowIso: () => string }) {
  let inFlight = false;
  return {
    get saving() {
      return inFlight;
    },
    async save(rows: DraftRow[], uid: string | undefined): Promise<SaveResult> {
      if (inFlight) return { status: "ignored" };
      const blocker = saveBlocker(rows, uid, false);
      if (blocker !== undefined) return { status: "blocked", reason: blocker };
      inFlight = true;
      try {
        const nowIso = deps.nowIso();
        const tasks = rows.map((row) => draftToTask(rowToDraft(row), { id: deps.newId(), nowIso }));
        await deps.repo.saveMany(tasks);
        return { status: "saved", count: tasks.length };
      } catch (error) {
        return { status: "error", message: error instanceof Error ? error.message : "No se pudo guardar." };
      } finally {
        inFlight = false;
      }
    },
  };
}
