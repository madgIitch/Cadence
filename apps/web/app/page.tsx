export default function Home() {
  return (
    <main style={{ display: "grid", placeItems: "center", minHeight: "100dvh" }}>
      <div style={{ display: "grid", gap: 16, justifyItems: "center" }}>
        <h1>Cadence</h1>
        <a href="/tareas" style={{ color: "#fff", padding: "12px 18px", border: "1px solid #fff", borderRadius: 8 }}>Mis tareas</a>
        <a href="/simulador" style={{ color: "#fff", padding: "12px 18px", border: "1px solid #fff", borderRadius: 8 }}>Simulador</a>
        <a href="/salud" style={{ color: "#fff", padding: "12px 18px", border: "1px solid #fff", borderRadius: 8 }}>Datos de salud</a>
      </div>
    </main>
  );
}
