import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("./gates.config.json", import.meta.url)));
const ALWAYS = ["docs/", "spec/", "progress/", ".harness/"]; // memoria: siempre permitida fuera del scope

// 64 MB: la salida completa de la suite no debe cortarse ni matar el proceso (el límite por defecto de execSync es 1 MB).
const MAX_BUFFER = 64 * 1024 * 1024;
function run(cmd) {
  try { return { ok: true, out: execSync(cmd, { stdio: "pipe", encoding: "utf8", maxBuffer: MAX_BUFFER }) }; }
  catch (e) { return { ok: false, out: (e.stdout ?? "") + (e.stderr ?? "") + (e.code === "ENOBUFS" ? "\n[gates] salida demasiado grande: el proceso se cortó" : "") }; }
}

/**
 * Resumen de la salida de un gate fallido. Los runners (vitest, tsc, eslint, pytest) dejan los fallos al final o repartidos entre
 * cientos de líneas en verde, así que nunca se toma el principio: se toman las líneas que señalan un fallo y el final de la salida.
 * La salida completa queda en `.harness/logs/` (ver `saveLog`).
 */
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const SIGNAL = [
  /(^|\s)(FAIL|FAILED)\b/, // vitest y pytest
  /(^|\s)[×✗✖]\s/, // test fallido en vitest
  /AssertionError|TypeError|ReferenceError|SyntaxError/,
  /^\s*(Error|ERROR)\b/,
  /error TS\d+/, // tsc
  /\s\d+:\d+\s+error\s/, // eslint
  /^\s*(Expected|Received)\b|expected .* to /, // aserciones
  /Test Files\s|^\s*Tests\s+\d/, // resumen de vitest
  /^\s*❯ .*\.(test|spec)\.[cm]?[tj]sx?:\d+/, // posición del fallo en vitest
  /^E\s{2,}|short test summary/, // pytest
  /Archivos fuera de scope|warnings \(máx|\[gates\]/, // gates propios
];
export function failureDigest(raw, { maxLines = 60, tailChars = 2500 } = {}) {
  const out = String(raw ?? "").replace(ANSI, "").replace(/\r/g, "");
  const seen = new Set(), signals = [];
  for (const line of out.split("\n")) {
    const text = line.trimEnd();
    // Las líneas JSON son logs de la app durante los tests ({"event":…,"message":"TypeError"}), no fallos.
    if (!text.trim() || text.trimStart().startsWith("{") || seen.has(text) || !SIGNAL.some((pattern) => pattern.test(text))) continue;
    seen.add(text);
    signals.push(text.length > 300 ? `${text.slice(0, 300)}…` : text);
    if (signals.length >= maxLines) { signals.push("… (más líneas de fallo en el log completo)"); break; }
  }
  const tail = out.length > tailChars ? `…${out.slice(-tailChars)}` : out;
  return [signals.length ? `Líneas de fallo:\n${signals.join("\n")}` : "Sin líneas de fallo reconocibles.", `Final de la salida:\n${tail.trim()}`].join("\n\n");
}

/** Guarda la salida completa del gate fallido (se sobrescribe en cada intento) y devuelve su ruta relativa al repo. */
export function saveLog(task, gateName, out, dir = new URL("./logs/", import.meta.url)) {
  try {
    mkdirSync(dir, { recursive: true });
    const name = `${String(task?.id ?? "sin-id").replace(/[^\w.-]+/g, "_")}-${String(gateName).replace(/[^\w.-]+/g, "_")}.log`;
    writeFileSync(new URL(name, dir), String(out ?? "").replace(ANSI, ""));
    return `.harness/logs/${name}`;
  } catch { return null; }
}

export function diffScopeGate(task) {
  const declared = task.scope ?? [];
  if (declared.length === 0) return { ok: true, out: "" };
  const changed = execSync("git status --porcelain -uall", { encoding: "utf8" })
    .split("\n").map((l) => unquoteStatusPath(l.slice(3).trim())).filter(Boolean)
    .map((p) => (p.includes(" -> ") ? p.split(" -> ")[1] : p)); // archivos modificados Y nuevos
  const allowed = [...declared, ...ALWAYS];
  const outside = changed.filter((f) => !allowed.some((p) => matchesScope(f, p)));
  return outside.length === 0 ? { ok: true, out: "" } : { ok: false, out: `Archivos fuera de scope: ${outside.join(", ")}` };
}
function matchesScope(path, pattern) {
  if (!pattern.includes("*")) return path === pattern || (pattern.endsWith("/") && path.startsWith(pattern));
  if (pattern.endsWith("/**")) return path.startsWith(pattern.slice(0, -2));
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  const expression = escaped.replace(/\*\*\//g, "(?:.*/)?").replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*");
  return new RegExp(`^${expression}$`).test(path);
}
function unquoteStatusPath(path) {
  if (path.startsWith('"') && path.endsWith('"')) {
    return JSON.parse(path);
  }
  return path;
}
export async function runGates(task) {
  const failures = [];
  for (const gate of cfg.gates) {
    let res = gate.name === "diff-scope" ? diffScopeGate(task) : run(gate.cmd);
    if (res.ok && gate.maxWarnings != null) {
      const n = (res.out.match(new RegExp(gate.warningPattern, "g")) ?? []).length;
      if (n > gate.maxWarnings) res = { ok: false, out: `${n} warnings (máx ${gate.maxWarnings})\n${res.out}` };
    }
    if (!res.ok) {
      // Antes se guardaban los primeros 4000 caracteres: con vitest eran siempre tests en verde y el fallo quedaba fuera.
      const log = saveLog(task, gate.name, res.out);
      failures.push(`### Gate fallido: ${gate.name}\n${failureDigest(res.out)}${log ? `\n\nSalida completa: ${log}` : ""}`);
      if (gate.blocking !== false) break;
    }
  }
  return { passed: failures.length === 0, failureOutput: failures.join("\n\n") };
}
