import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { readInterview, writeInterview, renderInterview, interviewPath, answersHash } from "./interview.mjs";

const SPEC = "spec.json";
const SPECDIR = "spec";
const DIMENSIONS = [
  "data_model", "error_states", "edge_cases", "auth_secrets",
  "external_contracts", "ui_states", "rollback_compat", "tests",
];

// Pregunta base por dimensión: el entrevistador (el agente de la sesión) la sustituye por una concreta.
const DIM_PROMPTS = {
  data_model: "¿Qué datos, tipos o esquemas cambian o se crean, y quién es su fuente de verdad?",
  error_states: "¿Qué puede fallar y qué ve o hace el sistema en cada caso?",
  edge_cases: "¿Qué entradas límite, vacías o concurrentes hay que contemplar?",
  auth_secrets: "¿Qué credenciales, permisos o secretos intervienen y dónde viven?",
  external_contracts: "¿Qué contratos con APIs, paquetes o servicios externos se tocan o se exponen?",
  ui_states: "¿Qué estados de interfaz (carga, vacío, error) cambian?",
  rollback_compat: "¿Cómo se revierte y qué compatibilidad hacia atrás hay que mantener?",
  tests: "¿Qué pruebas demuestran cada criterio de aceptación?",
};

const sh = (cmd) => execSync(cmd, { stdio: "pipe", encoding: "utf8" });
const tryCommit = (paths, msg) => { try { sh(`git add ${paths}`); sh(`git commit -q -m ${JSON.stringify(msg)} -- ${paths}`); } catch {} };
const loadSpec = () => JSON.parse(readFileSync(SPEC, "utf8"));
const saveSpec = (s) => writeFileSync(SPEC, JSON.stringify(s, null, 2) + "\n");

function normalizeList(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (!v) return [];
  return String(v).split(/\n/).map((s) => s.replace(/^[-*]\s*/, "").trim()).filter(Boolean);
}

function parseNumberedSection(md, heading) {
  if (!md) return [];
  const section = (md.split(`## ${heading}`)[1] || "").split("\n## ")[0];
  const items = [];
  let current = null;
  for (const rawLine of section.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const numbered = line.match(/^\d+\.\s+(.*)$/);
    if (numbered) {
      if (current) items.push(current.trim());
      current = numbered[1];
    } else if (current) {
      current += ` ${line}`;
    }
  }
  if (current) items.push(current.trim());
  return items;
}

function parseScopeSection(md) {
  if (!md) return [];
  const section = (md.split("## Scope propuesto")[1] || "").split("\n## ")[0];
  return section.split("\n")
    .map((l) => l.trim().match(/^-\s+`?([^`]+)`?$/)?.[1]?.trim())
    .filter(Boolean);
}

function normalizeGuesses(v) {
  const guesses = Array.isArray(v) ? v : (v ? [v] : []);
  return guesses.map((g) => {
    if (typeof g === "string") return g;
    if (g && typeof g === "object") {
      const vals = ["question", "point", "text", "reason"].map((k) => g[k]).filter((x) => typeof x === "string" && x.trim());
      return vals.length ? vals.join(" — ") : JSON.stringify(g);
    }
    return String(g);
  }).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

// Garantiza que las 8 dimensiones existan (un dim ausente = sin cubrir, con pregunta).
function fillDims(dims = {}) {
  const out = {};
  for (const d of DIMENSIONS) out[d] = dims[d] ?? { addressed: false, question: "Aclara esta dimensión (el agente no la cubrió)." };
  return out;
}

function feature(spec, id) {
  const f = spec.features.find((x) => String(x.id) === String(id));
  if (!f) throw new Error(`Feature ${id} no existe`);
  return f;
}
function dimList(intv, dims) {
  if (!intv?.dimensions) return [];
  return dims.filter((d) => intv.dimensions[d] && (intv.dimensions[d].notes || intv.dimensions[d].addressed))
    .map((d) => `- **${d}:** ${intv.dimensions[d].notes || "ok"}`);
}

// Escribe el spec aprobado a spec/<id>-<name>/ con requirements.md, design.md y tasks.md.
function writeSpecFolder(f, intv) {
  const dir = `${SPECDIR}/${f.id}-${f.name}`;
  mkdirSync(dir, { recursive: true });
  const meta = `- name: \`${f.name}\` · priority: ${f.priority ?? "-"} · sdd: ${f.sdd === false ? "false" : "true"}\n- aprobado por: ${f.approved_by} · ${f.approved_at}`;

  const req = [`# ${f.id} · ${f.title} — Requisitos`, "", meta, "", "## Contexto", "", f.description ?? "", ""];
  if (f.acceptance?.length) { req.push("## Requisitos funcionales", ""); f.acceptance.forEach((a, i) => req.push(`R${i + 1}. ${a}`)); req.push(""); }
  const cons = dimList(intv, ["error_states", "auth_secrets", "rollback_compat"]);
  if (cons.length) req.push("## Restricciones", "", ...cons, "");
  writeFileSync(`${dir}/requirements.md`, req.join("\n") + "\n");

  const des = [`# ${f.id} · ${f.title} — Diseño`, ""];
  if (f.scope?.length) des.push("## Scope (archivos que puede tocar)", "", ...f.scope.map((s) => `- \`${s}\``), "");
  const dd = dimList(intv, ["data_model", "external_contracts", "edge_cases", "ui_states"]);
  if (dd.length) des.push("## Enfoque", "", ...dd, "");
  if (intv?.answers && Object.keys(intv.answers).length) des.push("## Decisiones de la entrevista", "", ...Object.entries(intv.answers).map(([k, v]) => `- **${k}:** ${v}`), "");
  writeFileSync(`${dir}/design.md`, des.join("\n") + "\n");

  const tk = [`# ${f.id} · ${f.title} — Tareas`, "", "Checklist de implementación. El agente marca [x] al completar; los gates verifican.", ""];
  if (f.acceptance?.length) f.acceptance.forEach((a, i) => tk.push(`- [ ] (T${i + 1}) ${a}  ↔ R${i + 1}`));
  else tk.push(`- [ ] ${f.description ?? f.title}`);
  tk.push("- [ ] Tests que cubran los criterios de aceptación");
  writeFileSync(`${dir}/tasks.md`, tk.join("\n") + "\n");
  return dir;
}

function appendOnce(path, marker, lines) {
  mkdirSync("docs", { recursive: true });
  const current = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (current.includes(marker)) return;
  writeFileSync(path, `${current.trimEnd()}\n\n${lines.join("\n")}\n`);
}

// Alimenta docs/ con contexto durable al aprobar specs. Esto evita que docs/ quede
// como placeholder eterno y convierte cada aprobación en memoria reutilizable.
function writeDocsFromSpec(f, intv) {
  const marker = `<!-- harness:${f.id} -->`;
  const title = f.title ?? f.name ?? f.id;
  const scope = (f.scope ?? []).map((s) => `  - \`${s}\``);
  const approach = dimList(intv, ["data_model", "external_contracts", "edge_cases", "ui_states"]);
  appendOnce("docs/ARCHITECTURE.md", marker, [
    marker,
    `## ${f.id} · ${title}`,
    "",
    f.description ?? "",
    "",
    "### Scope aprobado",
    "",
    ...(scope.length ? scope : ["  - (sin scope declarado)"]),
    "",
    ...(approach.length ? ["### Contexto técnico", "", ...approach, ""] : []),
  ]);

  const decisions = dimList(intv, ["auth_secrets", "rollback_compat", "tests"]);
  appendOnce("docs/DECISIONS.md", marker, [
    marker,
    `## ${new Date().toISOString().slice(0, 10)} · ${f.id} aprobado`,
    "",
    `Contexto: se aprobó el spec \`${f.id}\` (${title}).`,
    "",
    ...(decisions.length ? ["Decisiones registradas:", "", ...decisions] : ["Decisión: implementar según el spec aprobado."]),
    "",
    "Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.",
  ]);
}

// Determinista: crea la plantilla de entrevista. El agente de la sesión la rellena (preguntas
// concretas, respuestas **R:**, cobertura ✅, scope y acceptance) y luego corre `answer`.
function interview(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.sdd === false) { console.log(`Feature ${id} es sdd:false → sin entrevista. Apruébala: spec.mjs approve ${id}`); return; }
  const path = interviewPath(f);
  if (existsSync(path)) { console.log(`La entrevista ya existe: ${path} (no se sobrescribe). Edítala y corre: spec.mjs answer ${id}`); return; }
  const dimensions = Object.fromEntries(DIMENSIONS.map((d) => [d, { addressed: false, question: DIM_PROMPTS[d] }]));
  writeInterview(f, renderInterview(f, { dimensions, scope: f.scope ?? [], acceptance: f.acceptance ?? [] }, {}, []));
  console.log(`Plantilla creada en ${path}.`);
  console.log("Rellénala (pregunta concreta y **R:** por dimensión abierta; pasa a ✅ las cubiertas) y corre: spec.mjs answer " + id);
}

// Determinista: lee la entrevista editada y decide si la spec está lista. Una dimensión cuenta
// como cubierta si está marcada ✅ o tiene respuesta **R:**.
function answer(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  refuseParked(f);
  const prior = readInterview(f);
  if (!prior.md) throw new Error(`No existe ${interviewPath(f)}. Corre antes: spec.mjs interview ${id}`);
  const acceptance = parseNumberedSection(prior.md, "Acceptance propuesto");
  const scope = parseScopeSection(prior.md);
  const dimensions = {};
  for (const d of DIMENSIONS) {
    const cur = prior.dimensions[d] ?? {};
    const question = prior.md.match(new RegExp(`### \[${d}\] ([^\n]*)`))?.[1] ?? DIM_PROMPTS[d];
    dimensions[d] = { addressed: cur.addressed === true || Boolean(prior.answers[d]), notes: cur.notes && cur.notes !== "pendiente" ? cur.notes : "", question };
  }
  const missing = DIMENSIONS.filter((d) => !dimensions[d].addressed);
  writeInterview(f, renderInterview(f, { dimensions, scope, acceptance }, prior.answers, []));
  if (missing.length) {
    console.log(`Feature ${id} aún NO está lista — dimensiones sin cubrir:`);
    missing.forEach((d) => console.log(`  [${d}] ${dimensions[d].question}`));
    return;
  }
  if (!acceptance.length) throw new Error(`Falta "Acceptance propuesto" en ${interviewPath(f)}.`);
  if (!scope.length) throw new Error(`Falta "Scope propuesto" en ${interviewPath(f)}.`);
  f.acceptance = acceptance; f.scope = scope; f.status = "spec_ready";
  saveSpec(spec);
  console.log(`Feature ${id} → spec_ready (dimensiones cubiertas).`);
  console.log(`Antes de aprobar, repasa ambigüedades bloqueantes del acceptance (QA adversarial). Aprueba con: spec.mjs approve ${id}`);
}


// Una feature apartada o pospuesta no se toca con answer / force-ready: lo reactivarían sin decirlo. Primero unshelve / unpostpone.
const PARKED = ["shelved", "postponed"];
const refuseParked = (f) => { if (PARKED.includes(f.status)) throw new Error(`Feature ${f.id} está ${f.status === "shelved" ? "apartada (shelved): reactívala con unshelve" : "pospuesta (postponed): reactívala con unpostpone"} antes de seguir con su entrevista.`); };
function forceReady(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  refuseParked(f);
  if (f.sdd === false) { console.log(`Feature ${id} es sdd:false; usa approve directo.`); return; }
  const prior = readInterview(f);
  const acceptance = parseNumberedSection(prior.md, "Acceptance propuesto");
  const scope = parseScopeSection(prior.md);
  if (!acceptance.length) throw new Error(`No hay "Acceptance propuesto" en ${interviewPath(f)}. Edita la entrevista o corre answer antes de force-ready.`);
  if (!scope.length) throw new Error(`No hay "Scope propuesto" en ${interviewPath(f)}. Edita la entrevista o corre answer antes de force-ready.`);
  f.acceptance = acceptance;
  f.scope = scope;
  f.status = "spec_ready";
  f.manual_spec_ready = true;
  f.manual_spec_ready_at = new Date().toISOString();
  f.manual_spec_ready_reason = "Dev override: Fase 0 marcada como suficientemente especificada pese a suposiciones pendientes.";
  saveSpec(spec);
  console.log(`Feature ${id} → spec_ready por override manual. Revisa y aprueba: spec.mjs approve ${id}`);
}

function approve(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  const by = process.env.USER || process.env.USERNAME || "dev";
  let intv = null;
  if (f.sdd !== false) {
    if (f.status !== "spec_ready") throw new Error(`Feature ${id} debe estar en spec_ready (está en ${f.status}). Completa la entrevista.`);
    intv = readInterview(f);
    f.answers_hash = answersHash(intv.answers);
  }
  f.spec_approved = true; f.approved_by = by; f.approved_at = new Date().toISOString();
  saveSpec(spec);
  const dir = writeSpecFolder(f, intv);
  writeDocsFromSpec(f, intv);
  tryCommit(`spec.json ${dir} docs`, `spec: approve #${f.id} ${f.name}`);
  console.log(`Feature ${id} aprobada por ${by}. Spec durable en ${dir}/ (requirements, design, tasks)`);
}

function done(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.status !== "review_pending") throw new Error(`Feature ${id} no está en review_pending (está en ${f.status}).`);
  f.status = "done"; saveSpec(spec);
  tryCommit("spec.json", `chore: #${f.id} ${f.name} → done`);
  console.log(`Feature ${id} → done. (Para descartarla en su lugar: git revert del commit feat(${f.name}).)`);
}

// Apartar una feature (decisión del dev): sale de la cola y de los avisos, conserva su spec y se puede reactivar.
// Solo se aparta lo que aún no se ha implementado: una feature en review_pending/done se cierra o se revierte, no se aparta.
const SHELVABLE = ["pending", "spec_ready", "blocked"];
function shelve(id, reason) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.status === "shelved") throw new Error(`Feature ${id} ya está apartada.`);
  if (!SHELVABLE.includes(f.status)) throw new Error(`Feature ${id} está en ${f.status}: solo se pueden apartar ${SHELVABLE.join(", ")}. Una feature implementada se cierra con done o se revierte con git revert.`);
  const why = String(reason ?? "").trim();
  if (why.length < 10) throw new Error('Indica el motivo (mínimo 10 caracteres): node .harness/spec.mjs shelve <id> "motivo".');
  const dependents = spec.features.filter((x) => x.status !== "done" && x.status !== "shelved" && (x.dependencies ?? []).includes(f.id));
  f.shelved_from = f.status;
  f.status = "shelved";
  f.shelved_at = new Date().toISOString().slice(0, 10);
  f.shelved_reason = why;
  saveSpec(spec);
  tryCommit("spec.json", `chore: #${f.id} ${f.name} → shelved`);
  console.log(`Feature ${id} → shelved (estaba en ${f.shelved_from}). Sale de la cola; conserva su spec. Reactivar: spec.mjs unshelve ${id}`);
  if (dependents.length) console.log(`⚠️  Dependen de ella y siguen vivas: ${dependents.map((x) => x.id).join(", ")}. Revisa si también deben apartarse.`);
}

function unshelve(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.status !== "shelved") throw new Error(`Feature ${id} no está apartada (está en ${f.status}).`);
  f.status = f.shelved_from === "pending" || f.shelved_from === "spec_ready" ? f.shelved_from : "spec_ready";
  delete f.shelved_from; delete f.shelved_at; delete f.shelved_reason;
  saveSpec(spec);
  tryCommit("spec.json", `chore: #${f.id} ${f.name} → ${f.status} (reactivada)`);
  console.log(`Feature ${id} reactivada → ${f.status}.`);
}

// Posponer una feature (decisión del dev): el spec es bueno, pero HOY no hace falta. A diferencia de shelved (no se va a hacer ahora, sin más), una pospuesta espera un
// DISPARADOR: algo observable que diga «ahora sí» (un fallo que se repite, un número que se pasa, una petición). Sin disparador no se pospone: se aparta.
// Conserva su entrevista, su spec y su aprobación; sale de la cola; el orquestador en seco la lista con su disparador para que no se olvide.
const POSTPONABLE = ["pending", "spec_ready", "blocked"];
function postpone(id, trigger) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.status === "postponed") throw new Error(`Feature ${id} ya está pospuesta.`);
  if (f.status === "shelved") throw new Error(`Feature ${id} está apartada (shelved): reactívala con unshelve antes de posponerla.`);
  if (!POSTPONABLE.includes(f.status)) throw new Error(`Feature ${id} está en ${f.status}: solo se pueden posponer ${POSTPONABLE.join(", ")}. Una feature implementada se cierra con done o se revierte con git revert.`);
  const when = String(trigger ?? "").trim();
  if (when.length < 10) throw new Error('Indica el disparador, lo observable que dirá «ahora sí» (mínimo 10 caracteres): node .harness/spec.mjs postpone <id> "cuando …".');
  const dependents = spec.features.filter((x) => x.status !== "done" && x.status !== "shelved" && x.status !== "postponed" && (x.dependencies ?? []).includes(f.id));
  f.postponed_from = f.status;
  f.status = "postponed";
  f.postponed_at = new Date().toISOString().slice(0, 10);
  f.postponed_trigger = when;
  saveSpec(spec);
  tryCommit("spec.json", `chore: #${f.id} ${f.name} → postponed`);
  console.log(`Feature ${id} → postponed (estaba en ${f.postponed_from}). Sale de la cola; conserva su spec y su aprobación. Disparador: ${when}`);
  console.log(`Reactivar cuando se cumpla: spec.mjs unpostpone ${id}`);
  if (dependents.length) console.log(`⚠️  Dependen de ella y siguen vivas: ${dependents.map((x) => x.id).join(", ")}. No podrán avanzar mientras esté pospuesta: revisa si también deben posponerse.`);
}

function unpostpone(id) {
  const spec = loadSpec();
  const f = feature(spec, id);
  if (f.status !== "postponed") throw new Error(`Feature ${id} no está pospuesta (está en ${f.status}).`);
  f.status = f.postponed_from === "pending" || f.postponed_from === "spec_ready" ? f.postponed_from : "spec_ready";
  delete f.postponed_from; delete f.postponed_at; delete f.postponed_trigger;
  saveSpec(spec);
  tryCommit("spec.json", `chore: #${f.id} ${f.name} → ${f.status} (reactivada)`);
  console.log(`Feature ${id} reactivada → ${f.status}.`);
}

const [cmd, id, ...rest] = process.argv.slice(2);
const cmds = { interview, answer, "force-ready": forceReady, approve, done, shelve: (x) => shelve(x, rest.join(" ")), unshelve, postpone: (x) => postpone(x, rest.join(" ")), unpostpone };
if (!cmds[cmd] || !id) { console.log('Uso: node .harness/spec.mjs <interview|answer|force-ready|approve|done|unshelve|unpostpone> <id>  |  shelve <id> "motivo"  |  postpone <id> "disparador"'); process.exit(1); }
cmds[cmd](id);
