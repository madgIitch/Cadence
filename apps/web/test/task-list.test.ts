import type { Task } from "@cadence/shared";
import { describe, expect, it } from "vitest";
import { applyTaskEdit, finishedTasks, orderedTasks } from "../lib/task-list";
import { createMemoryRepository, stripUndefined } from "../lib/task-repository";

const NOW = "2026-12-14T09:00:00Z";
const LATER = "2026-12-14T10:00:00Z";
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, subject: "Mates", durationMin: 30, cognitiveLoad: "medium", status: "todo", createdAt: NOW, updatedAt: NOW, ...patch,
});

describe("applyTaskEdit", () => {
  it("cambiar la dificultad recalcula la carga y actualiza updatedAt", () => {
    const edited = applyTaskEdit(task("a"), { difficulty: 9 }, LATER);
    expect(edited).toMatchObject({ difficulty: 9, cognitiveLoad: "high", updatedAt: LATER, createdAt: NOW });
    expect(applyTaskEdit(edited, { difficulty: 2 }, LATER).cognitiveLoad).toBe("mechanical");
  });

  it("edita título, duración y deadline, y deadline null la quita", () => {
    const edited = applyTaskEdit(task("a"), { title: "Nuevo", durationMin: 60, deadline: "2026-12-20T10:00:00Z" }, LATER);
    expect(edited).toMatchObject({ title: "Nuevo", durationMin: 60, deadline: "2026-12-20T10:00:00Z" });
    expect("deadline" in applyTaskEdit(edited, { deadline: null }, LATER)).toBe(false);
  });

  it("marca y desmarca urgente", () => {
    const on = applyTaskEdit(task("a"), { urgent: true }, LATER);
    expect(on.urgent).toBe(true);
    expect(applyTaskEdit(on, { urgent: false }, LATER).urgent).toBe(false);
  });

  it("rechaza ediciones inválidas nombrando el campo y no muta la tarea", () => {
    const original = task("a");
    expect(() => applyTaskEdit(original, { difficulty: 11 }, LATER)).toThrow();
    expect(() => applyTaskEdit(original, { title: "" }, LATER)).toThrowError(/title/);
    expect(() => applyTaskEdit(original, { durationMin: 3 }, LATER)).toThrowError(/durationMin/);
    expect(original).toEqual(task("a"));
  });
});

describe("orderedTasks", () => {
  it("ordena con planTasks (energía alta): carga y urgencia, sin orden manual", () => {
    const list = [task("mecanica", { cognitiveLoad: "mechanical" }), task("alta", { cognitiveLoad: "high" }), task("urgente", { cognitiveLoad: "mechanical", urgent: true })];
    expect(orderedTasks(list, NOW).map((p) => p.task.id)).toEqual(["urgente", "alta", "mecanica"]); // urgente: 0.5·0.3+0.5·1 = 0.65 > alta sin urgencia: 0.5
  });

  it("marcar urgente cambia el orden calculado", () => {
    const before = orderedTasks([task("a", { cognitiveLoad: "high" }), task("b", { cognitiveLoad: "mechanical" })], NOW).map((p) => p.task.id);
    const after = orderedTasks([task("a", { cognitiveLoad: "high" }), task("b", { cognitiveLoad: "mechanical", urgent: true })], NOW).map((p) => p.task.id);
    expect(before).toEqual(["a", "b"]);
    expect(after).toEqual(["b", "a"]);
    expect(orderedTasks([task("b", { urgent: true })], NOW)[0]?.item.urgent).toBe(true);
  });

  it("las hechas o saltadas no entran en el plan y se listan aparte", () => {
    const list = [task("a"), task("b", { status: "done" }), task("c", { status: "skipped" })];
    expect(orderedTasks(list, NOW).map((p) => p.task.id)).toEqual(["a"]);
    expect(finishedTasks(list).map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("lista vacía", () => {
    expect(orderedTasks([], NOW)).toEqual([]);
  });
});

describe("repositorio en memoria", () => {
  it("avisa de cada cambio, permite editar y borrar", async () => {
    const repo = createMemoryRepository([task("a")]);
    const seen: string[][] = [];
    const stop = repo.subscribe((ts) => seen.push(ts.map((t) => t.id)), () => undefined);
    await repo.put(applyTaskEdit(task("a"), { urgent: true }, LATER));
    await repo.saveMany([task("b")]);
    await repo.remove("a");
    stop();
    await repo.remove("b");
    expect(seen).toEqual([["a"], ["a"], ["a", "b"], ["b"]]);
  });

  it("stripUndefined quita las claves sin valor", () => {
    expect(stripUndefined({ a: 1, b: undefined })).toEqual({ a: 1 });
  });
});
