"use client";

import { computeCci, planTasks, type BiometricReading, type Task } from "@cadence/shared";
import { EmailAuthProvider, linkWithCredential, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { cadenceAuth, createFirestoreRepository, simulatorRepository, useEmulators, watchUser } from "../../lib/firebase-client";
import { controls, createReading, createReadingPublisher, presets, type Signals } from "../../lib/simulator";
import styles from "./simulador.module.css";

export default function SimulatorPage() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  useEffect(() => watchUser((next) => {
    setUser(next);
    setError("");
  }, () => setError("No se pudo iniciar la sesión en Firebase.")), []);
  return (
    <main className={styles.page}>
      <header><Link href="/" aria-label="Volver al inicio">←</Link><h1>Simulador</h1></header>
      <p>Prueba cómo cambia la recomendación del reloj con la misma cuenta en ambos dispositivos.</p>
      {user ? <Simulator key={user.uid} user={user} /> : <p role="status">{error || "Conectando con Firebase…"}</p>}
    </main>
  );
}

function Account({ user }: { user: User }) {
  const [linked, setLinked] = useState(!user.isAnonymous);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signingIn = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingIn.current) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password"));
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    signingIn.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "link") {
        await linkWithCredential(user, EmailAuthProvider.credential(email, password));
        setLinked(true);
      } else {
        await signInWithEmailAndPassword(cadenceAuth(), email, password);
      }
    } catch (failure) {
      const code = (failure as { code?: string }).code;
      if (code === "auth/email-already-in-use" || code === "auth/credential-already-in-use") {
        setError("El correo ya está asociado a otra cuenta. Tus tareas siguen en la sesión actual.");
      } else {
        setError(action === "link" ? "No se pudo vincular la cuenta. Revisa el correo y la contraseña." : "No se pudo iniciar sesión. Revisa los datos de acceso.");
      }
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={styles.account}>
      <h2>Cuenta del reloj</h2>
      {linked ? (
        <>
          <p>Inicia sesión en el reloj con {user.email}.</p>
          <button type="button" onClick={() => void signOut(cadenceAuth()).catch(() => setError("No se pudo cerrar sesión."))}>Cerrar sesión</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <label>Correo <input name="email" type="email" autoComplete="email" required /></label>
          <label>Contraseña <input name="password" type="password" autoComplete="current-password" minLength={6} required /></label>
          <button type="submit" value="link" disabled={busy}>Vincular y conservar mis tareas</button>
          <button type="submit" value="sign-in" disabled={busy}>Entrar con otra cuenta</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function Simulator({ user }: { user: User }) {
  const [signals, setSignals] = useState<Signals>(presets.Descansado);
  const [selected, setSelected] = useState<string>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reading, setReading] = useState<BiometricReading>();
  const [status, setStatus] = useState<"pending" | "confirmed" | "rejected">();
  const [loadError, setLoadError] = useState(false);
  const preserveDraft = useRef(false);
  const currentSignals = useRef(signals);
  const repo = useMemo(() => simulatorRepository(user.uid), [user.uid]);
  const publisher = useMemo(() => createReadingPublisher(repo.publish, (next) => {
    preserveDraft.current = next !== "confirmed";
    setStatus(next);
  }), [repo]);

  useEffect(() => {
    const stopReading = repo.subscribe((next) => {
      setReading(next);
      if (!preserveDraft.current) {
        setSelected(undefined);
        currentSignals.current = { ...next, sleepMinutes: next.sleepMinutes ?? 0 };
        setSignals(currentSignals.current);
      }
    }, () => setLoadError(true));
    const stopTasks = createFirestoreRepository(user.uid).subscribe(setTasks, () => setLoadError(true));
    return () => {
      publisher.dispose();
      stopReading();
      stopTasks();
    };
  }, [publisher, repo, user.uid]);

  function change(next: Signals, deferred: boolean, preset?: string) {
    currentSignals.current = next;
    setSignals(next);
    setSelected(preset);
    const update = createReading(next, crypto.randomUUID(), new Date().toISOString());
    if (useEmulators) console.info("CADENCE_APPLIED", update.id, Date.now());
    publisher.change(update, deferred);
  }

  const cci = reading && computeCci(reading);
  const plan = cci && reading && planTasks(tasks, cci, reading.capturedAt);
  const block = plan && plan.items.find((item) => !item.deferred);
  const task = block && tasks.find(({ id }) => id === block.taskId);

  return (
    <>
      <div className={styles.presets} role="group" aria-label="Escenario">
        {Object.entries(presets).map(([name, preset]) => (
          <button key={name} type="button" aria-pressed={selected === name} onClick={() => change(preset, false, name)}>{name}</button>
        ))}
      </div>
      <div className={styles.controls}>
        {controls.map(({ field, label, unit, min, max }) => (
          <label key={field}>{label}<strong>{signals[field]} <small>{unit}</small></strong>
            <input type="range" min={min} max={max} step={1} value={signals[field]}
              onChange={(event) => change({ ...currentSignals.current, [field]: event.currentTarget.valueAsNumber }, true)}
              onPointerUp={publisher.finish} onPointerCancel={publisher.finish} onKeyUp={publisher.finish} onBlur={publisher.finish} />
          </label>
        ))}
        <div>Movimiento<strong>{signals.movementLevel.toLocaleString("es-ES")}</strong></div>
      </div>
      <section className={styles.preview} aria-label="Recomendación confirmada">
        <div className={styles.score}><span>CCI</span><strong>{cci?.cci ?? "—"}</strong></div>
        <div>
          <p>El reloj recomendará</p>
          <strong>{task && block ? `${task.title} · ${block.blockMin} min` :
            !plan ? "Aplica un escenario" :
            plan.items.length === 0 ? "Sin tareas pendientes" :
            plan.recovery ? (plan.recovery.action === "rest" ? "Pausa · 15 min" : "Respiración guiada · 5 min") : "Tareas aplazadas"}</strong>
        </div>
      </section>
      <small>Índice orientativo para planificar el estudio, sin finalidad diagnóstica.</small>
      <div role="status">
        {status === "pending" && "Pendiente de confirmación"}
        {status === "confirmed" && "Lectura sincronizada"}
        {status === "rejected" && <>No se pudo sincronizar la lectura. <button onClick={publisher.retry}>Reintentar</button></>}
        {loadError && <p>No se pudo consultar la sincronización.</p>}
      </div>
      <Account user={user} />
    </>
  );
}
