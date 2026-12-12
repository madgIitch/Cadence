"use client";

import { MAX_SYLLABUS_CHARS, MAX_DRAFTS, Task } from "@cadence/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { blankRow, breakdown, canBreakdown, saveBlocker, setDifficulty, setDuration, validateRow, type DraftRow } from "../../lib/drafts";
import { createFirestoreRepository, watchUid } from "../../lib/firebase-client";
import { toIsoUtc } from "../../lib/datetime";
import { createSaveController } from "../../lib/save-controller";
import type { TaskRepository } from "../../lib/task-repository";
import { TaskFields } from "./fields";
import { SavedTasks } from "./saved-tasks";

const button = { padding: "10px 14px", borderRadius: 8, border: "1px solid #777", background: "#1b1b1b", color: "#fff", font: "inherit", cursor: "pointer", minHeight: 44 } as const;
const primary = { ...button, background: "#fff", color: "#000", border: "1px solid #fff" } as const;
/** Una fila recién añadida no enseña «título obligatorio» hasta que el estudiante intenta guardar. */
function rowErrors(row: DraftRow, showErrors: boolean) {
  const errors = validateRow(row);
  if (!showErrors && row.title === "") delete errors.title;
  return errors;
}

const EXAMPLE = "Matemáticas:\n- Estudiar el tema 4 de derivadas\n- Resolver los problemas 1 a 10\n- Copiar las fórmulas\n\nHistoria:\n- Redactar el ensayo sobre la Ilustración";

export default function TareasPage() {
  const [uid, setUid] = useState<string | undefined>();
  const [accountRevision, setAccountRevision] = useState(0);
  const [authError, setAuthError] = useState<string | undefined>();
  const previousUid = useRef<string | undefined>(undefined);
  useEffect(() => watchUid((nextUid) => {
    if (previousUid.current !== undefined && previousUid.current !== nextUid) {
      setAccountRevision((value) => value + 1);
    }
    previousUid.current = nextUid;
    setUid(nextUid);
    setAuthError(undefined);
  }, (e) => setAuthError(e.message)), []);
  return <Tareas key={accountRevision} uid={uid} authError={authError} />;
}

function Tareas({ uid, authError }: { uid?: string; authError?: string }) {
  const [repo, setRepo] = useState<TaskRepository | undefined>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadError, setLoadError] = useState<string | undefined>();

  const [text, setText] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [notice, setNotice] = useState<string | undefined>();
  const [saveError, setSaveError] = useState<string | undefined>();
  const [saved, setSaved] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const keyCounter = useRef(0);
  const newKey = () => `row-${(keyCounter.current += 1)}`;

  useEffect(() => {
    if (uid === undefined) return;
    const next = createFirestoreRepository(uid);
    setRepo(next);
    return next.subscribe(setTasks, (e) => setLoadError(e.message));
  }, [uid]);

  const controller = useMemo(
    () => (repo ? createSaveController({ repo, newId: () => crypto.randomUUID(), nowIso: () => toIsoUtc(new Date()) }) : undefined),
    [repo],
  );

  const tooLong = text.length > MAX_SYLLABUS_CHARS;
  const blocker = saveBlocker(rows, controller ? uid : undefined, saving);

  function onBreakdown() {
    setSaved(undefined);
    setSaveError(undefined);
    const result = breakdown(text, newKey);
    if (result.kind === "ok") {
      setRows(result.rows);
      setShowErrors(false);
      setNotice(result.truncated ? `Había más de ${MAX_DRAFTS} tareas: se muestran las ${MAX_DRAFTS} primeras.` : undefined);
    } else {
      setRows([]);
      setNotice(result.kind === "no_tasks" ? "No encontré tareas en el texto." : result.kind === "too_long" ? `El texto supera los ${result.max} caracteres.` : undefined);
    }
  }

  async function onSave() {
    setShowErrors(true);
    if (!controller || blocker !== undefined) return;
    setSaving(true);
    setSaveError(undefined);
    const result = await controller.save(rows, uid);
    setSaving(false);
    if (result.status === "saved") {
      setRows([]);
      setText("");
      setShowErrors(false);
      setSaved(`${result.count} tarea${result.count === 1 ? "" : "s"} guardada${result.count === 1 ? "" : "s"}.`);
    } else if (result.status === "error") {
      setSaveError(`No se pudo guardar: ${result.message}`);
    }
  }

  const patchRow = (key: string, fn: (row: DraftRow) => DraftRow) => setRows((rs) => rs.map((r) => (r.key === key ? fn(r) : r)));

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 16, display: "grid", gap: 20 }}>
      <h1 style={{ margin: 0 }}>Tareas</h1>

      <section aria-labelledby="desglose" style={{ display: "grid", gap: 10 }}>
        <h2 id="desglose" style={{ margin: 0, fontSize: 18 }}>Desglosar un temario</h2>
        <label htmlFor="texto" style={{ fontSize: 14 }}>Pega aquí el temario, los deberes o tus apuntes</label>
        <textarea id="texto" rows={7} value={text} placeholder={EXAMPLE} aria-invalid={tooLong} aria-describedby="texto-ayuda" onChange={(e) => setText(e.target.value)} style={{ padding: 10, borderRadius: 8, border: "1px solid #555", background: "#111", color: "#fff", font: "inherit" }} />
        <span id="texto-ayuda" style={{ fontSize: 13, color: tooLong ? "#ff8a80" : "#bbb" }} role={tooLong ? "alert" : undefined}>
          {tooLong ? `El texto supera el límite de ${MAX_SYLLABUS_CHARS} caracteres (${text.length}).` : `${text.length} / ${MAX_SYLLABUS_CHARS} caracteres. Una tarea por línea; las líneas con «:» o «#» son asignaturas.`}
        </span>
        <div>
          <button type="button" style={{ ...primary, opacity: canBreakdown(text) ? 1 : 0.5 }} disabled={!canBreakdown(text)} onClick={onBreakdown}>Desglosar</button>
        </div>
        {notice && <p role="status" style={{ margin: 0, color: "#ffd180" }}>{notice}</p>}
        {notice?.startsWith("No encontré") && (
          <div><button type="button" style={button} onClick={() => { setRows([blankRow(newKey())]); setNotice(undefined); }}>Añadir tarea a mano</button></div>
        )}
      </section>

      {rows.length > 0 && (
        <section aria-labelledby="borradores" style={{ display: "grid", gap: 14 }}>
          <h2 id="borradores" style={{ margin: 0, fontSize: 18 }}>Revisa las tareas ({rows.length})</h2>
          <p style={{ margin: 0, fontSize: 14, color: "#bbb" }}>Desglose automático sin IA: la dificultad es una sugerencia, ajústala.</p>
          {rows.map((row, i) => (
            <article key={row.key} aria-label={`Tarea ${i + 1}`} style={{ border: "1px solid #444", borderRadius: 10, padding: 12, display: "grid", gap: 10 }}>
              <TaskFields
                idPrefix={row.key}
                values={row}
                errors={rowErrors(row, showErrors)}
                minDuration={15}
                maxDuration={45}
                onChange={(patch) =>
                  patchRow(row.key, (r) => {
                    let next = { ...r, ...patch };
                    if (patch.difficulty !== undefined) next = setDifficulty(r, patch.difficulty);
                    if (patch.durationMin !== undefined) next = setDuration(next, patch.durationMin);
                    return next;
                  })
                }
              />
              <div><button type="button" style={button} onClick={() => setRows((rs) => rs.filter((r) => r.key !== row.key))}>Eliminar</button></div>
            </article>
          ))}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" style={button} onClick={() => setRows((rs) => [...rs, blankRow(newKey())])}>Añadir tarea</button>
            <button type="button" style={{ ...primary, opacity: blocker === undefined ? 1 : 0.6 }} aria-disabled={blocker !== undefined} onClick={onSave}>{saveError ? "Reintentar" : saving ? "Guardando…" : "Guardar"}</button>
          </div>
          {blocker && <p role="status" style={{ margin: 0, fontSize: 14, color: "#ffd180" }}>{blocker}</p>}
          {saveError && <p role="alert" style={{ margin: 0, color: "#ff8a80" }}>{saveError} Tus tareas siguen aquí.</p>}
        </section>
      )}

      {saved && <p role="status" style={{ margin: 0, color: "#a5d6a7" }}>{saved}</p>}
      {authError && <p role="alert" style={{ margin: 0, color: "#ff8a80" }}>No se pudo iniciar sesión: {authError}</p>}

      <section aria-labelledby="guardadas" style={{ display: "grid", gap: 10 }}>
        <h2 id="guardadas" style={{ margin: 0, fontSize: 18 }}>Mis tareas</h2>
        {loadError && <p role="alert" style={{ margin: 0, color: "#ff8a80" }}>No se pudieron cargar las tareas: {loadError}</p>}
        {repo ? <SavedTasks tasks={tasks} repo={repo} /> : <p style={{ margin: 0, color: "#bbb" }}>Iniciando sesión…</p>}
      </section>
    </main>
  );
}
