"use client";

import { computeCci, realReading, type HealthSnapshot } from "@cadence/shared";
import type { User } from "firebase/auth";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cadenceAuth, watchHealth, watchLive, watchUser } from "../../lib/firebase-client";
import { currentSummary } from "../../lib/live";
import styles from "../simulador/simulador.module.css";

const messages: Record<string, string> = {
  setup: "La conexión requiere configurar Google Health API.",
  session: "La sesión de Cadence ha caducado.",
  "link-cadence": "Vincula tu cuenta Cadence antes de conectar Google.",
  "oauth-state": "El permiso de conexión ha caducado. Vuelve a conectar Google.",
  scopes: "Google no concedió acceso a todas las señales solicitadas.",
  revoked: "El acceso de Google se ha revocado. Puedes volver a conectar.",
  google: "No se pudo actualizar desde Google. Puedes reintentarlo.",
  "already-connected": "Google ya está conectado a esta cuenta.",
  disconnected: "Google está desconectado.",
  "connection-changed": "La conexión cambió durante la actualización.",
};

export default function HealthPage() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  useEffect(() => watchUser(setUser, () => setError("No se pudo iniciar sesión en Cadence.")), []);
  return (
    <main className={styles.page}>
      <header><Link href="/" aria-label="Volver al inicio">←</Link><h1>Datos de salud</h1></header>
      <p>Cadence lee el pulso en reposo, la HRV, el sueño y los pasos de Google para calcular tu plan.</p>
      {user ? <Connection key={user.uid} user={user} /> : <p role="status">{error || "Conectando con Cadence…"}</p>}
      <Link href="/simulador">Abrir simulador</Link>
    </main>
  );
}

function Connection({ user }: { user: User }) {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [snapshot, setSnapshot] = useState<HealthSnapshot>();
  const run = useRef<((action: string) => Promise<void>) | undefined>(undefined);

  useEffect(() => {
    if (user.isAnonymous) return;
    let active = true;
    const controller = new AbortController();
    const stop = watchHealth(user.uid, setSnapshot, () => setMessage("No se pudo leer el estado de sincronización."));
    async function request(action: string) {
      const token = await user.getIdToken();
      if (!active || cadenceAuth().currentUser?.uid !== user.uid) return {};
      const response = await fetch("/api/salud", {
        method: "POST", signal: controller.signal,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ action, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      const result = await response.json() as { error?: string; connected?: boolean; url?: string };
      if (!active) return {};
      if (!response.ok) throw new Error(result.error ?? "google");
      if (result.connected !== undefined) setConnected(result.connected);
      return result;
    }
    async function perform(action: string) {
      setBusy(true);
      setMessage("");
      try {
        const result = await request(action);
        if (result.url) window.location.assign(result.url);
        if (action === "disconnect" && active) setSnapshot(undefined);
        if ((action === "finish" || action === "status") && result.connected) await request("sync");
      } catch (error) {
        if (!active) return;
        const code = (error as Error).message;
        if (code === "revoked" || code === "disconnected") {
          setConnected(false);
          setSnapshot(undefined);
        }
        setMessage(messages[code] ?? messages.google!);
      } finally {
        if (active) setBusy(false);
      }
    }
    run.current = perform;
    const result = new URLSearchParams(location.search).get("google");
    const setup = async () => {
      if (!active) return;
      if (result) history.replaceState(null, "", "/salud");
      await perform(result === "finish" ? "finish" : "status");
      if (active && result === "denied") setMessage("Se canceló el acceso a Google.");
      if (active && result === "invalid") setMessage(messages["oauth-state"]!);
    };
    void Promise.resolve().then(setup);
    return () => {
      active = false;
      run.current = undefined;
      controller.abort();
      stop();
    };
  }, [user]);

  const expiry = snapshot?.expiresAt;
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const remaining = expiry ? Date.parse(expiry) - Date.now() : 0;
    setExpired(remaining <= 0);
    if (remaining > 0) {
      const timer = setTimeout(() => setExpired(true), remaining);
      return () => clearTimeout(timer);
    }
  }, [expiry]);

  if (user.isAnonymous) return <p>Vincula tu cuenta Cadence desde el <Link href="/simulador">simulador</Link>.</p>;

  const current = snapshot && realReading(snapshot, new Date());
  const cci = current && computeCci(current.reading, { baseline: current.baseline });
  const missing = { hrv: "HRV", pulse: "pulso", movement: "movimiento", baseline: "línea base" };

  return (
    <>
      <LivePanel uid={user.uid} />
      <section className={styles.account} aria-label="Conexión de Google">
        <p role="status">{message || (busy ? "Consultando Google…" : connected ? "Google conectado" : "Google desconectado")}</p>
        {connected ? (
          <>
            <button disabled={busy} onClick={() => void run.current?.("sync")}>Actualizar</button>
            <button disabled={busy} onClick={() => void run.current?.("disconnect")}>Desconectar Google</button>
          </>
        ) : <button disabled={busy || message === messages.setup} onClick={() => void run.current?.("connect")}>Conectar Google</button>}
      </section>
      {connected && snapshot && (
        <section className={styles.account} aria-label="Datos reales">
          <h2>Datos reales · Google Health</h2>
          {snapshot.observedDate && <p>Medición del {snapshot.observedDate}</p>}
          <p>Última actualización {new Date(snapshot.synchronizedAt).toLocaleString("es-ES")}</p>
          <div className={styles.controls}>
            <div>HRV<strong>{snapshot.hrvRmssdMs === undefined ? "—" : `${snapshot.hrvRmssdMs} ms`}</strong></div>
            <div>Pulso en reposo<strong>{snapshot.heartRateBpm === undefined ? "—" : `${snapshot.heartRateBpm} lpm`}</strong></div>
            <div>Sueño<strong>{snapshot.sleepMinutes === undefined ? "—" : `${snapshot.sleepMinutes} min`}</strong></div>
            <div>Pasos {snapshot.stepsDate}<strong>{snapshot.steps ?? "—"}</strong></div>
          </div>
          {snapshot.missing.length > 0 && <p>Pendiente de {snapshot.missing.map(signal => missing[signal]).join(", ")}.</p>}
          {snapshot.baselineDays < 7 && <p>Calibración {snapshot.baselineDays} de 7 días.</p>}
          {cci ? <p>CCI {cci.cci}</p> : expiry && expired ? <p>Lectura caducada.</p> : null}
        </section>
      )}
    </>
  );
}

function LivePanel({ uid }: { uid: string }) {
  const [data, setData] = useState<unknown>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const stop = watchLive(uid, value => {
      setNow(Date.now());
      setData(value);
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(timer); stop(); };
  }, [uid]);
  const live = currentSummary(data, now);
  return (
    <section className={styles.account} aria-label="Sesión en vivo">
      <h2>Sesión en vivo</h2>
      {live ? <>
        <p>{live.source === "sensor" ? "Sensores del reloj" : "Simulación"} · {new Date(live.capturedAt).toLocaleTimeString("es-ES")}</p>
        <div className={styles.controls}>
          <div>Pulso<strong>{live.heartRateBpm === undefined ? "—" : Math.round(live.heartRateBpm) + " lpm"}</strong></div>
          <div>Muñeca<strong>{live.moving === undefined ? "—" : live.moving ? "En movimiento" : "En reposo"}</strong></div>
        </div>
      </> : <p>Sin señal. Durante un bloque, activa la medición y «Compartir en web» en el reloj.</p>}
    </section>
  );
}
