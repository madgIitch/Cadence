import {
  MAX_SYLLABUS_CHARS,
  TaskDraft,
  durationFromDifficulty,
  loadFromDifficulty,
  splitSyllabusWithInfo,
  type CognitiveLoad,
} from "@cadence/shared";

/** Fila editable del borrador. `key` solo sirve a React; `deadline` es ISO-8601 UTC o "" si no hay. */
export type DraftRow = {
  key: string;
  title: string;
  subject: string;
  difficulty: number;
  durationMin: number;
  urgent: boolean;
  deadline: string;
  /** Si el estudiante tocó la duración, cambiar la dificultad ya no la reescribe. */
  durationTouched: boolean;
};

export type RowField = "title" | "subject" | "difficulty" | "durationMin" | "deadline";
export type RowErrors = Partial<Record<RowField, string>>;

export const LOAD_LABELS: Record<CognitiveLoad, string> = { mechanical: "mecánica", medium: "media", high: "alta" };

const FIELD_MESSAGES: Record<RowField, string> = {
  title: "El título es obligatorio (máximo 200 caracteres).",
  subject: "La asignatura es obligatoria (máximo 100 caracteres).",
  difficulty: "La dificultad debe ser un entero de 1 a 10.",
  durationMin: "La duración debe ser un múltiplo de 5 entre 15 y 45 minutos.",
  deadline: "La fecha límite no es válida.",
};

export function rowToDraft(row: DraftRow): Record<string, unknown> {
  return {
    title: row.title,
    subject: row.subject,
    difficulty: row.difficulty,
    durationMin: row.durationMin,
    ...(row.urgent ? { urgent: true } : {}),
    ...(row.deadline === "" ? {} : { deadline: row.deadline }),
  };
}

/** Errores por campo de una fila (vacío si es válida). Usa el mismo esquema que el guardado. */
export function validateRow(row: DraftRow): RowErrors {
  const result = TaskDraft.safeParse(rowToDraft(row));
  if (result.success) return {};
  const errors: RowErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && field in FIELD_MESSAGES) errors[field as RowField] = FIELD_MESSAGES[field as RowField];
  }
  return errors;
}

export const isRowValid = (row: DraftRow) => Object.keys(validateRow(row)).length === 0;

/** Carga que resulta de la dificultad de la fila, o `undefined` si la dificultad no es válida todavía. */
export function loadOf(row: Pick<DraftRow, "difficulty">): CognitiveLoad | undefined {
  try {
    return loadFromDifficulty(row.difficulty);
  } catch {
    return undefined;
  }
}

export function blankRow(key: string): DraftRow {
  return { key, title: "", subject: "General", difficulty: 5, durationMin: durationFromDifficulty(5), urgent: false, deadline: "", durationTouched: false };
}

export function setDifficulty(row: DraftRow, difficulty: number): DraftRow {
  const next = { ...row, difficulty };
  if (!row.durationTouched && loadOf(next) !== undefined) next.durationMin = durationFromDifficulty(difficulty);
  return next;
}

export function setDuration(row: DraftRow, durationMin: number): DraftRow {
  return { ...row, durationMin, durationTouched: true };
}

export type Breakdown =
  | { kind: "empty" }
  | { kind: "too_long"; max: number }
  | { kind: "no_tasks" }
  | { kind: "ok"; rows: DraftRow[]; truncated: boolean };

/** «Desglosar» solo se habilita con texto no vacío y dentro del límite. */
export const canBreakdown = (text: string) => text.trim() !== "" && text.length <= MAX_SYLLABUS_CHARS;

export function breakdown(text: string, newKey: () => string): Breakdown {
  if (text.trim() === "") return { kind: "empty" };
  if (text.length > MAX_SYLLABUS_CHARS) return { kind: "too_long", max: MAX_SYLLABUS_CHARS };
  const { drafts, truncated } = splitSyllabusWithInfo(text);
  if (drafts.length === 0) return { kind: "no_tasks" };
  const rows = drafts.map<DraftRow>((d) => ({
    key: newKey(),
    title: d.title,
    subject: d.subject,
    difficulty: d.difficulty,
    durationMin: d.durationMin,
    urgent: d.urgent === true,
    deadline: d.deadline ?? "",
    durationTouched: false,
  }));
  return { kind: "ok", rows, truncated };
}

/** «Guardar» exige filas, todas válidas, sesión resuelta y ningún guardado en curso. */
export function saveBlocker(rows: DraftRow[], uid: string | undefined, saving: boolean): string | undefined {
  if (uid === undefined) return "Esperando a que se inicie la sesión…";
  if (saving) return "Guardando…";
  if (rows.length === 0) return "No hay tareas que guardar.";
  if (!rows.every(isRowValid)) return "Corrige las filas marcadas antes de guardar.";
  return undefined;
}
