import { MAX_DRAFTS, MAX_SYLLABUS_CHARS } from "@cadence/shared";
import { describe, expect, it } from "vitest";
import { blankRow, breakdown, canBreakdown, isRowValid, loadOf, saveBlocker, setDifficulty, setDuration, validateRow, type DraftRow } from "../lib/drafts";

let n = 0;
const key = () => `k${(n += 1)}`;
const row = (patch: Partial<DraftRow> = {}): DraftRow => ({ ...blankRow(key()), title: "Estudiar", ...patch });

describe("breakdown", () => {
  it("texto vacío o solo espacios: no hay desglose y «Desglosar» está deshabilitado", () => {
    expect(canBreakdown("")).toBe(false);
    expect(canBreakdown("  \n ")).toBe(false);
    expect(breakdown("  ", key)).toEqual({ kind: "empty" });
    expect(canBreakdown("algo")).toBe(true);
  });

  it("más de 20 000 caracteres: aviso y no procesa", () => {
    const long = "a".repeat(MAX_SYLLABUS_CHARS + 1);
    expect(canBreakdown(long)).toBe(false);
    expect(breakdown(long, key)).toEqual({ kind: "too_long", max: MAX_SYLLABUS_CHARS });
    expect(canBreakdown("a".repeat(MAX_SYLLABUS_CHARS))).toBe(true);
  });

  it("sin ninguna línea útil: no_tasks", () => {
    expect(breakdown("Mates:\n---\n", key)).toEqual({ kind: "no_tasks" });
  });

  it("genera filas editables con dificultad, duración y asignatura", () => {
    const result = breakdown("Mates:\n- Estudiar derivadas\n- Copiar fórmulas", key);
    if (result.kind !== "ok") throw new Error("se esperaba ok");
    expect(result.truncated).toBe(false);
    expect(result.rows.map((r) => [r.title, r.subject, r.difficulty, r.durationMin, r.urgent, r.deadline])).toEqual([
      ["Estudiar derivadas", "Mates", 8, 45, false, ""],
      ["Copiar fórmulas", "Mates", 2, 15, false, ""],
    ]);
    expect(new Set(result.rows.map((r) => r.key)).size).toBe(2);
    expect(result.rows.every(isRowValid)).toBe(true);
  });

  it("avisa de que se recortó a 30", () => {
    const text = Array.from({ length: MAX_DRAFTS + 5 }, (_, i) => `Tarea ${i}`).join("\n");
    const result = breakdown(text, key);
    expect(result.kind === "ok" && result.rows.length === MAX_DRAFTS && result.truncated).toBe(true);
  });
});

describe("validación de filas", () => {
  it("una fila válida no tiene errores", () => {
    expect(validateRow(row())).toEqual({});
  });

  it.each([
    ["título vacío", { title: "  " }, "title"],
    ["título de 201 caracteres", { title: "a".repeat(201) }, "title"],
    ["asignatura vacía", { subject: "" }, "subject"],
    ["dificultad 0", { difficulty: 0 }, "difficulty"],
    ["dificultad 11", { difficulty: 11 }, "difficulty"],
    ["dificultad no entera", { difficulty: 4.5 }, "difficulty"],
    ["dificultad vacía (NaN)", { difficulty: Number.NaN }, "difficulty"],
    ["duración 10", { durationMin: 10 }, "durationMin"],
    ["duración 50", { durationMin: 50 }, "durationMin"],
    ["duración 32", { durationMin: 32 }, "durationMin"],
    ["fecha límite inválida", { deadline: "mañana" }, "deadline"],
  ])("marca %s en el campo", (_name, patch, field) => {
    const errors = validateRow(row(patch));
    expect(Object.keys(errors)).toContain(field);
    expect(isRowValid(row(patch))).toBe(false);
  });

  it("acepta los bordes de dificultad y duración", () => {
    for (const patch of [{ difficulty: 1 }, { difficulty: 10 }, { durationMin: 15 }, { durationMin: 45 }]) {
      expect(validateRow(row(patch))).toEqual({});
    }
  });

  it("una fila inválida bloquea guardar", () => {
    expect(saveBlocker([row(), row({ title: "" })], "u1", false)).toMatch(/Corrige/);
  });
});

describe("dificultad y duración", () => {
  it("cambiar la dificultad recalcula la duración si no se tocó", () => {
    const r = setDifficulty(row({ difficulty: 5, durationMin: 30 }), 9);
    expect(r).toMatchObject({ difficulty: 9, durationMin: 45 });
    expect(setDifficulty(r, 2).durationMin).toBe(15);
  });

  it("si el estudiante cambió la duración, la dificultad ya no la reescribe", () => {
    const touched = setDuration(row(), 20);
    expect(touched.durationTouched).toBe(true);
    expect(setDifficulty(touched, 10)).toMatchObject({ difficulty: 10, durationMin: 20 });
  });

  it("una dificultad inválida no cambia la duración", () => {
    expect(setDifficulty(row({ durationMin: 30 }), 11).durationMin).toBe(30);
    expect(setDifficulty(row({ durationMin: 30 }), Number.NaN).durationMin).toBe(30);
  });

  it("muestra la carga resultante", () => {
    expect([1, 3, 4, 7, 8, 10].map((difficulty) => loadOf({ difficulty }))).toEqual(["mechanical", "mechanical", "medium", "medium", "high", "high"]);
    expect(loadOf({ difficulty: 0 })).toBeUndefined();
  });
});

describe("saveBlocker", () => {
  it("sin sesión, guardando, sin filas o con filas inválidas no se puede guardar", () => {
    expect(saveBlocker([row()], undefined, false)).toMatch(/sesión/);
    expect(saveBlocker([row()], "u1", true)).toMatch(/Guardando/);
    expect(saveBlocker([], "u1", false)).toMatch(/No hay/);
    expect(saveBlocker([row()], "u1", false)).toBeUndefined();
  });
});
