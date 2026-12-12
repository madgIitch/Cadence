"use client";

import type { Task } from "@cadence/shared";
import { useState } from "react";
import { toIsoUtc } from "../../lib/datetime";
import { LOAD_LABELS, validateRow, type DraftRow } from "../../lib/drafts";
import { applyTaskEdit, finishedTasks, orderedTasks } from "../../lib/task-list";
import type { TaskRepository } from "../../lib/task-repository";
import { TaskFields, type FieldValues } from "./fields";

const button = { padding: "8px 12px", borderRadius: 8, border: "1px solid #777", background: "#1b1b1b", color: "#fff", font: "inherit", cursor: "pointer", minHeight: 44 } as const;

const valuesOf = (t: Task): FieldValues => ({
  title: t.title,
  subject: t.subject,
  difficulty: t.difficulty ?? Number.NaN,
  durationMin: t.durationMin,
  urgent: t.urgent === true,
  deadline: t.deadline ?? "",
});

function SavedTask({ task, order, repo }: { task: Task; order?: number; repo: TaskRepository }) {
  const [values, setValues] = useState<FieldValues>(() => valuesOf(task));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  // Una tarea antigua puede no tener dificultad: el borrador no la valida hasta que el estudiante la rellene.
  const asRow = (v: FieldValues): DraftRow => ({ key: task.id, ...v, durationTouched: true });
  const errors = (() => {
    const e = validateRow(asRow(values));
    if (Number.isNaN(values.difficulty) && task.difficulty === undefined) delete e.difficulty;
    delete e.durationMin;
    return e;
  })();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  const saveEdits = () =>
    run(async () => {
      const edit = {
        title: values.title,
        subject: values.subject,
        durationMin: values.durationMin,
        urgent: values.urgent,
        deadline: values.deadline === "" ? null : values.deadline,
        ...(Number.isNaN(values.difficulty) ? {} : { difficulty: values.difficulty }),
      };
      await repo.put(applyTaskEdit(task, edit, toIsoUtc(new Date())));
      setOpen(false);
    });

  const toggleUrgent = (urgent: boolean) =>
    run(async () => {
      setValues((v) => ({ ...v, urgent }));
      await repo.put(applyTaskEdit(task, { urgent }, toIsoUtc(new Date())));
    });

  return (
    <li style={{ border: "1px solid #444", borderRadius: 10, padding: 12, display: "grid", gap: 8, listStyle: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <strong>{order !== undefined ? `${order}. ` : ""}{task.title}</strong>
        <span style={{ fontSize: 13, color: "#bbb" }}>
          {task.subject} · {task.durationMin} min · carga {LOAD_LABELS[task.cognitiveLoad]}
          {task.difficulty !== undefined ? ` (${task.difficulty}/10)` : ""}
          {task.urgent ? " · urgente" : ""}
          {task.status !== "todo" ? ` · ${task.status}` : ""}
        </span>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={button} disabled={busy} aria-pressed={task.urgent === true} onClick={() => toggleUrgent(task.urgent !== true)}>{task.urgent ? "Quitar urgente" : "Marcar urgente"}</button>
        <button type="button" style={button} disabled={busy} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Cerrar" : "Editar"}</button>
        <button type="button" style={button} disabled={busy} onClick={() => run(() => repo.remove(task.id))}>Borrar</button>
      </div>
      {open && (
        <div style={{ display: "grid", gap: 10 }}>
          <TaskFields idPrefix={`saved-${task.id}`} values={values} errors={errors} minDuration={5} maxDuration={480} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
          <div><button type="button" style={button} disabled={busy || Object.keys(errors).length > 0} onClick={saveEdits}>Guardar cambios</button></div>
        </div>
      )}
      {error && <p role="alert" style={{ margin: 0, color: "#ff8a80" }}>{error}</p>}
    </li>
  );
}

export function SavedTasks({ tasks, repo }: { tasks: Task[]; repo: TaskRepository }) {
  const planned = orderedTasks(tasks, toIsoUtc(new Date()));
  const finished = finishedTasks(tasks);
  if (tasks.length === 0) return <p style={{ margin: 0, color: "#bbb" }}>Aún no tienes tareas. Pega un temario arriba para empezar.</p>;
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p style={{ margin: 0, fontSize: 13, color: "#bbb" }}>Orden calculado con energía alta (provisional): primero la carga y la urgencia. No se guarda un orden manual.</p>
      <ol style={{ margin: 0, padding: 0, display: "grid", gap: 10 }}>
        {planned.map(({ task, item }) => <SavedTask key={task.id} task={task} order={item.order} repo={repo} />)}
      </ol>
      {finished.length > 0 && (
        <>
          <h3 style={{ margin: "8px 0 0", fontSize: 15 }}>Hechas o saltadas</h3>
          <ul style={{ margin: 0, padding: 0, display: "grid", gap: 10 }}>{finished.map((t) => <SavedTask key={t.id} task={t} repo={repo} />)}</ul>
        </>
      )}
    </div>
  );
}
