import { describe, expect, it } from "vitest";
import { MAX_DRAFTS, MAX_SYLLABUS_CHARS, Task, TaskDraft, draftToTask, loadFromDifficulty, splitSyllabus, splitSyllabusWithInfo, suggestDifficulty } from "../src";

const titles = (text: string) => splitSyllabus(text).map((d) => d.title);

describe("splitSyllabus: troceo", () => {
  it("una sola línea es una tarea", () => {
    expect(splitSyllabus("Leer el capítulo 3")).toEqual([{ title: "Leer el capítulo 3", subject: "General", difficulty: 5, durationMin: 30 }]);
  });

  it("separa por líneas, viñetas, numeración, guiones y ';' e ignora líneas vacías", () => {
    const text = ["- uno", "* dos", "• tres", "1. cuatro", "2) cinco", "(3) seis", "", "   ", "siete; ocho ;nueve", "---"].join("\n");
    expect(titles(text)).toEqual(["uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"]);
  });

  it("acepta saltos de línea de Windows", () => {
    expect(titles("a\r\nb\r\n")).toEqual(["a", "b"]);
  });

  it("la cabecera más cercana es la asignatura y 'General' si no hay", () => {
    const text = "Antes\n# Matemáticas\n- Derivadas\nFísica:\n- Cinemática\n- Dinámica";
    expect(splitSyllabus(text).map((d) => [d.title, d.subject])).toEqual([
      ["Antes", "General"],
      ["Derivadas", "Matemáticas"],
      ["Cinemática", "Física"],
      ["Dinámica", "Física"],
    ]);
  });

  it("una cabecera sin tareas debajo no genera tarea", () => {
    expect(splitSyllabus("Historia:\nQuímica:\n- Enlaces").map((d) => [d.title, d.subject])).toEqual([["Enlaces", "Química"]]);
  });

  it("conserva las líneas duplicadas", () => {
    expect(titles("Repasar\nRepasar")).toEqual(["Repasar", "Repasar"]);
  });

  it("recorta títulos de más de 200 caracteres sin perder la tarea", () => {
    const [draft] = splitSyllabus("x".repeat(500));
    expect(draft?.title).toHaveLength(200);
  });

  it("texto vacío o solo espacios no produce tareas", () => {
    expect(splitSyllabus("")).toEqual([]);
    expect(splitSyllabus("  \n \n")).toEqual([]);
  });
});

describe("splitSyllabus: dificultad sugerida", () => {
  it.each([
    ["Estudiar el tema 4", 8],
    ["Demostrar el teorema", 8],
    ["Resolver los problemas del 1 al 10", 8],
    ["Redactar el ensayo", 8],
    ["Preparar el EXAMEN final", 8],
    ["Proyecto de grupo", 8],
    ["Copiar los apuntes", 2],
    ["Pasar a limpio el resumen", 2],
    ["Subrayar el texto", 2],
    ["Entregar la ficha", 2],
    ["Leer el capítulo", 5],
  ])("%s → %i", (line, difficulty) => {
    expect(suggestDifficulty(line)).toBe(difficulty);
  });

  it("no distingue mayúsculas ni tildes", () => {
    expect(suggestDifficulty("DEMOSTRAR")).toBe(8);
    expect(suggestDifficulty("Resolución de problemas")).toBe(8);
    expect(suggestDifficulty("Exámenes parciales")).toBe(8);
    expect(suggestDifficulty("Diseño")).toBe(5);
  });

  it("con palabras de ambos tipos gana la alta", () => {
    expect(suggestDifficulty("Copiar y estudiar los apuntes")).toBe(8);
  });

  it("no confunde palabras que solo contienen una raíz", () => {
    expect(suggestDifficulty("Conformar el grupo")).toBe(5);
    expect(suggestDifficulty("Ordenador")).toBe(5);
  });

  it("cada borrador es válido y su duración sale de la dificultad", () => {
    for (const d of splitSyllabus("Estudiar\nCopiar\nLeer")) {
      expect(TaskDraft.parse(d)).toEqual(d);
      expect(d.durationMin).toBe({ mechanical: 15, medium: 30, high: 45 }[loadFromDifficulty(d.difficulty)]);
    }
  });
});

describe("splitSyllabus: límites y determinismo", () => {
  it(`devuelve como mucho ${MAX_DRAFTS} borradores y avisa del recorte`, () => {
    const text = Array.from({ length: 45 }, (_, i) => `Tarea ${i + 1}`).join("\n");
    const result = splitSyllabusWithInfo(text);
    expect(result.drafts).toHaveLength(MAX_DRAFTS);
    expect(result.truncated).toBe(true);
    expect(result.drafts[0]?.title).toBe("Tarea 1");
    expect(splitSyllabusWithInfo("a\nb").truncated).toBe(false);
  });

  it("exactamente 30 no se considera recortado", () => {
    expect(splitSyllabusWithInfo(Array.from({ length: 30 }, (_, i) => `t${i}`).join("\n")).truncated).toBe(false);
  });

  it("misma entrada, misma salida", () => {
    const text = "Mates:\n- Estudiar límites\n- Copiar fórmulas; Resolver problemas";
    expect(splitSyllabus(text)).toEqual(splitSyllabus(text));
  });

  it("rechaza un texto de más de 20 000 caracteres y lo que no es texto, nombrando text", () => {
    expect(() => splitSyllabus("a".repeat(MAX_SYLLABUS_CHARS + 1))).toThrowError(/text/);
    expect(() => splitSyllabus("a".repeat(MAX_SYLLABUS_CHARS))).not.toThrow();
    expect(() => splitSyllabus(42)).toThrowError(/text/);
  });
});

describe("draftToTask", () => {
  const NOW = "2026-12-14T09:00:00Z";
  const draft = { title: "Estudiar", subject: "Mates", difficulty: 9, durationMin: 45 };

  it("produce una Task válida con la carga derivada de la dificultad", () => {
    const task = draftToTask(draft, { id: "t1", nowIso: NOW });
    expect(Task.parse(task)).toEqual(task);
    expect(task).toMatchObject({ id: "t1", cognitiveLoad: "high", difficulty: 9, status: "todo", createdAt: NOW, updatedAt: NOW });
    expect("urgent" in task).toBe(false);
    expect("deadline" in task).toBe(false);
  });

  it("conserva urgent y deadline cuando existen", () => {
    const task = draftToTask({ ...draft, difficulty: 2, durationMin: 15, urgent: false, deadline: "2026-12-20T10:00:00Z" }, { id: "t2", nowIso: NOW });
    expect(task).toMatchObject({ cognitiveLoad: "mechanical", urgent: false, deadline: "2026-12-20T10:00:00Z" });
  });

  it("rechaza borradores inválidos nombrando el campo", () => {
    expect(() => draftToTask({ ...draft, difficulty: 11 }, { id: "t", nowIso: NOW })).toThrowError(/difficulty/);
    expect(() => draftToTask({ ...draft, durationMin: 50 }, { id: "t", nowIso: NOW })).toThrowError(/durationMin/);
    expect(() => draftToTask({ ...draft, durationMin: 20 + 1 }, { id: "t", nowIso: NOW })).toThrow();
    expect(() => draftToTask({ ...draft, title: "  " }, { id: "t", nowIso: NOW })).toThrowError(/title/);
    expect(() => draftToTask(draft, { id: "t", nowIso: "ayer" })).toThrowError(/nowIso/);
  });
});
