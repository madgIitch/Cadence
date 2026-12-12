"use client";

import { LOAD_LABELS, loadOf, type RowErrors } from "../../lib/drafts";
import { isoToLocal, localToIso } from "../../lib/datetime";

export type FieldValues = { title: string; subject: string; difficulty: number; durationMin: number; urgent: boolean; deadline: string };

type Props = {
  idPrefix: string;
  values: FieldValues;
  errors: RowErrors;
  minDuration: number;
  maxDuration: number;
  onChange: (patch: Partial<FieldValues>) => void;
};

const input = { padding: "8px", borderRadius: 6, border: "1px solid #555", background: "#111", color: "#fff", font: "inherit", minHeight: 24 } as const;
const label = { display: "grid", gap: 4, fontSize: 14 } as const;
const errorStyle = { color: "#ff8a80", fontSize: 13 } as const;

const toNumber = (raw: string) => (raw.trim() === "" ? Number.NaN : Number(raw));

/** Campos editables de una tarea (borrador o guardada). Cada control tiene etiqueta y se maneja con teclado. */
export function TaskFields({ idPrefix, values, errors, minDuration, maxDuration, onChange }: Props) {
  const load = loadOf(values);
  const id = (name: string) => `${idPrefix}-${name}`;
  const err = (field: keyof RowErrors) => (errors[field] ? <span id={id(`${field}-error`)} role="alert" style={errorStyle}>{errors[field]}</span> : null);
  const describedBy = (field: keyof RowErrors) => (errors[field] ? id(`${field}-error`) : undefined);

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <label style={label} htmlFor={id("title")}>
        Título
        <input id={id("title")} style={input} value={values.title} aria-invalid={!!errors.title} aria-describedby={describedBy("title")} onChange={(e) => onChange({ title: e.target.value })} />
        {err("title")}
      </label>
      <label style={label} htmlFor={id("subject")}>
        Asignatura
        <input id={id("subject")} style={input} value={values.subject} aria-invalid={!!errors.subject} aria-describedby={describedBy("subject")} onChange={(e) => onChange({ subject: e.target.value })} />
        {err("subject")}
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <label style={label} htmlFor={id("difficulty")}>
          Dificultad (1–10)
          <input id={id("difficulty")} style={input} type="number" inputMode="numeric" min={1} max={10} step={1} value={Number.isNaN(values.difficulty) ? "" : values.difficulty} aria-invalid={!!errors.difficulty} aria-describedby={describedBy("difficulty")} onChange={(e) => onChange({ difficulty: toNumber(e.target.value) })} />
          <span aria-live="polite" style={{ fontSize: 13, color: "#bbb" }}>Carga: {load ? LOAD_LABELS[load] : "—"}</span>
          {err("difficulty")}
        </label>
        <label style={label} htmlFor={id("duration")}>
          Duración (min)
          <input id={id("duration")} style={input} type="number" inputMode="numeric" min={minDuration} max={maxDuration} step={5} value={Number.isNaN(values.durationMin) ? "" : values.durationMin} aria-invalid={!!errors.durationMin} aria-describedby={describedBy("durationMin")} onChange={(e) => onChange({ durationMin: toNumber(e.target.value) })} />
          {err("durationMin")}
        </label>
        <label style={label} htmlFor={id("deadline")}>
          Fecha límite (opcional)
          <input id={id("deadline")} style={input} type="datetime-local" value={isoToLocal(values.deadline)} aria-invalid={!!errors.deadline} aria-describedby={describedBy("deadline")} onChange={(e) => onChange({ deadline: localToIso(e.target.value) })} />
          {err("deadline")}
        </label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }} htmlFor={id("urgent")}>
        <input id={id("urgent")} type="checkbox" checked={values.urgent} onChange={(e) => onChange({ urgent: e.target.checked })} />
        Urgente
      </label>
    </div>
  );
}
