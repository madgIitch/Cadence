import { z } from "zod";
import { durationFromDifficulty, loadFromDifficulty } from "./difficulty";
import { Difficulty, Task } from "./schemas";

/** Máximo de caracteres que acepta `splitSyllabus`. */
export const MAX_SYLLABUS_CHARS = 20_000;
/** Máximo de borradores que devuelve `splitSyllabus`. */
export const MAX_DRAFTS = 30;
export const DEFAULT_SUBJECT = "General";

/** Dificultad sugerida por palabras clave. HEURÍSTICA propia, sin fuente; el estudiante la corrige. */
export const SUGGESTED_DIFFICULTY = { high: 8, mechanical: 2, medium: 5 } as const;

/** Raíces (sin tildes, en minúsculas) que indican producción o resolución. Gana sobre las mecánicas. */
const HIGH_STEMS = ["estudi", "demostr", "resolv", "resuelv", "resoluc", "redact", "ensay", "examen", "proyect", "problem"];
/** Raíces que indican trabajo mecánico. */
const MECHANICAL_STEMS = ["copi", "pasar a limpio", "subray", "format", "entreg", "imprim", "ordenar", "ficha"];

const stemRegex = (stems: string[]) => new RegExp(`\\b(?:${stems.join("|")})`);
const HIGH_RE = stemRegex(HIGH_STEMS);
const MECHANICAL_RE = stemRegex(MECHANICAL_STEMS);

/** Minúsculas y sin tildes (`ñ` incluida), para comparar palabras clave. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Borrador de tarea: aún sin `id`, estado ni fechas. `cognitiveLoad` se deriva de `difficulty`. */
export const TaskDraft = z.object({
  title: z.string().trim().min(1).max(200),
  subject: z.string().trim().min(1).max(100),
  difficulty: Difficulty,
  durationMin: z.number().int().min(15).max(45).multipleOf(5),
  urgent: z.boolean().optional(),
  deadline: z.iso.datetime().optional(),
});
export type TaskDraft = z.infer<typeof TaskDraft>;

export type SyllabusResult = { drafts: TaskDraft[]; truncated: boolean };

/** Dificultad inicial (2, 5 u 8) para una línea. Con palabras de ambos tipos gana la alta. */
export function suggestDifficulty(line: string): number {
  const text = normalizeText(line);
  if (HIGH_RE.test(text)) return SUGGESTED_DIFFICULTY.high;
  if (MECHANICAL_RE.test(text)) return SUGGESTED_DIFFICULTY.mechanical;
  return SUGGESTED_DIFFICULTY.medium;
}

const BULLET_RE = /^\s*(?:[-*•–—]+|\d+\s*[.)]|\(\d+\))\s+/;

/** Si la línea es una cabecera de asignatura (`# X` o `X:`), devuelve su nombre. */
function headingOf(line: string): string | undefined {
  const bare = line.replace(BULLET_RE, "").trim();
  const hashed = /^#+\s*(.+)$/.exec(bare);
  const name = hashed ? hashed[1]! : bare.endsWith(":") ? bare.slice(0, -1) : undefined;
  const trimmed = name?.replace(/[:\s]+$/, "").trim();
  return trimmed ? trimmed.slice(0, 100) : undefined;
}

/**
 * Parte un texto libre (temario, deberes, apuntes) en borradores de tarea. Función pura y determinista, sin red.
 * Separa por líneas, viñetas, numeración y `;`; la cabecera más cercana es la asignatura (`"General"` si no hay).
 * Lanza un error que nombra `text` si no es un texto o supera `MAX_SYLLABUS_CHARS`.
 */
export function splitSyllabusWithInfo(text: unknown): SyllabusResult {
  const raw = z.string({ error: "text debe ser un texto" }).max(MAX_SYLLABUS_CHARS, `text supera ${MAX_SYLLABUS_CHARS} caracteres`).parse(text);
  const all: TaskDraft[] = [];
  let subject = DEFAULT_SUBJECT;

  for (const line of raw.split(/\r?\n/)) {
    const heading = headingOf(line);
    if (heading !== undefined) {
      subject = heading;
      continue;
    }
    for (const piece of line.split(";")) {
      const title = piece.replace(BULLET_RE, "").trim();
      if (!/[\p{L}\p{N}]/u.test(title)) continue;
      const difficulty = suggestDifficulty(title);
      all.push({ title: title.slice(0, 200).trim(), subject, difficulty, durationMin: durationFromDifficulty(difficulty) });
    }
  }
  return { drafts: all.slice(0, MAX_DRAFTS), truncated: all.length > MAX_DRAFTS };
}

/** Como `splitSyllabusWithInfo`, devolviendo solo los borradores (a lo sumo `MAX_DRAFTS`). */
export function splitSyllabus(text: unknown): TaskDraft[] {
  return splitSyllabusWithInfo(text).drafts;
}

/**
 * Convierte un borrador en `Task`: añade `id`, `status: "todo"` y fechas (reloj inyectado) y deriva
 * `cognitiveLoad` de `difficulty`. Lanza un error que nombra el campo inválido.
 */
export function draftToTask(draft: unknown, meta: { id: string; nowIso: string }): Task {
  const d = TaskDraft.parse(draft);
  const nowIso = z.iso.datetime({ error: "nowIso debe ser una fecha-hora ISO-8601 UTC válida" }).parse(meta.nowIso);
  return Task.parse({
    id: meta.id,
    title: d.title,
    subject: d.subject,
    durationMin: d.durationMin,
    cognitiveLoad: loadFromDifficulty(d.difficulty),
    difficulty: d.difficulty,
    ...(d.urgent === undefined ? {} : { urgent: d.urgent }),
    ...(d.deadline === undefined ? {} : { deadline: d.deadline }),
    status: "todo",
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}
