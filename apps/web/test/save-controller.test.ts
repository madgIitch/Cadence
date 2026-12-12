import { Task } from "@cadence/shared";
import { describe, expect, it } from "vitest";
import { blankRow, type DraftRow } from "../lib/drafts";
import { createSaveController } from "../lib/save-controller";
import { createMemoryRepository } from "../lib/task-repository";

const NOW = "2026-12-14T09:00:00Z";
const rows = (n: number, patch: Partial<DraftRow> = {}): DraftRow[] => Array.from({ length: n }, (_, i) => ({ ...blankRow(`k${i}`), title: `Tarea ${i}`, difficulty: 8, durationMin: 45, ...patch }));
function setup() {
  const repo = createMemoryRepository();
  let id = 0;
  const controller = createSaveController({ repo, newId: () => `id-${(id += 1)}`, nowIso: () => NOW });
  return { repo, controller };
}

describe("createSaveController", () => {
  it("guarda todas las tareas en una sola escritura, con la carga derivada de la dificultad", async () => {
    const { repo, controller } = setup();
    const result = await controller.save(rows(3), "u1");
    expect(result).toEqual({ status: "saved", count: 3 });
    expect(repo.state.saveCalls).toBe(1);
    expect(repo.state.batchSizes).toEqual([3]);
    const saved = [...repo.tasks.values()];
    expect(saved.map((t) => Task.safeParse(t).success)).toEqual([true, true, true]);
    expect(saved[0]).toMatchObject({ id: "id-1", status: "todo", cognitiveLoad: "high", difficulty: 8, createdAt: NOW });
  });

  it("ignora un segundo clic mientras hay un guardado en curso", async () => {
    const { repo, controller } = setup();
    const first = controller.save(rows(2), "u1");
    expect(controller.saving).toBe(true);
    const second = await controller.save(rows(2), "u1");
    expect(second).toEqual({ status: "ignored" });
    expect(await first).toEqual({ status: "saved", count: 2 });
    expect(repo.state.saveCalls).toBe(1);
    expect(controller.saving).toBe(false);
  });

  it("si falla, devuelve el error, no guarda nada y permite reintentar", async () => {
    const { repo, controller } = setup();
    repo.state.failNext = new Error("sin red");
    const failed = await controller.save(rows(2), "u1");
    expect(failed).toEqual({ status: "error", message: "sin red" });
    expect(repo.tasks.size).toBe(0);
    expect(controller.saving).toBe(false);
    expect(await controller.save(rows(2), "u1")).toEqual({ status: "saved", count: 2 });
    expect(repo.tasks.size).toBe(2);
  });

  it("no escribe sin sesión ni con filas inválidas ni sin filas", async () => {
    const { repo, controller } = setup();
    expect(await controller.save(rows(1), undefined)).toMatchObject({ status: "blocked" });
    expect(await controller.save(rows(1, { difficulty: 11 }), "u1")).toMatchObject({ status: "blocked" });
    expect(await controller.save([], "u1")).toMatchObject({ status: "blocked" });
    expect(repo.state.saveCalls).toBe(0);
  });

  it("conserva urgent y deadline y no escribe campos sin valor", async () => {
    const { repo, controller } = setup();
    await controller.save(rows(1, { urgent: true, deadline: "2026-12-20T10:00:00Z" }), "u1");
    const [task] = [...repo.tasks.values()];
    expect(task).toMatchObject({ urgent: true, deadline: "2026-12-20T10:00:00Z" });
    await controller.save(rows(1), "u1");
    const plain = [...repo.tasks.values()].at(-1)!;
    expect("urgent" in plain || "deadline" in plain).toBe(false);
  });
});
