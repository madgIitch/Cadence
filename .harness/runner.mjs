import { spawnSync } from "node:child_process";

// El harness NO lanza ningún LLM por defecto: el agente de la sesión (el que lee HARNESS.md)
// entrevista, redacta el spec e implementa. El harness solo aporta estado, gates y memoria.
//
// Único uso de runAgent: el modo desatendido del orquestador (sin `--verify`). Ahí se delega en
// el comando que fije HARNESS_AGENT_CMD (cualquier CLI que lea el prompt por stdin e imprima la
// respuesta; HARNESS_AGENT_WRITE=1 indica que puede editar el repo). No hay proveedor ni modelo
// por defecto: el que sea vive en tu CLI, no aquí.
const IS_WIN = process.platform === "win32";
const TIMEOUT = Number(process.env.HARNESS_TIMEOUT_MS || 900000); // 15 min por corrida

export function runAgent(prompt, { write = false } = {}) {
  const cmd = process.env.HARNESS_AGENT_CMD;
  if (!cmd) {
    throw new Error(
      "No hay agente externo configurado (HARNESS_AGENT_CMD).\n" +
      "Implementa la feature en tu sesión y cierra con: node .harness/orchestrator.mjs --verify <id>"
    );
  }
  // Prompt por stdin: evita problemas de comillas/saltos de línea (sobre todo en Windows).
  const res = spawnSync(cmd, {
    input: prompt, encoding: "utf8", shell: true, timeout: TIMEOUT,
    maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "inherit"],
    env: { ...process.env, HARNESS_AGENT_WRITE: write ? "1" : "0" },
  });
  if (res.error) throw new Error(`No se pudo lanzar HARNESS_AGENT_CMD (${cmd}): ${res.error.message}`);
  if (res.status !== 0) throw new Error(`HARNESS_AGENT_CMD salió con código ${res.status}:\n${res.stdout || ""}`);
  return { text: (res.stdout || "").trim(), cost: null };
}
