import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const NOW = "2026-12-14T09:00:00Z";
/** Tarea válida según `Task` de packages/shared; `patch` la modifica para los casos inválidos. */
const task = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  title: "Estudiar derivadas",
  subject: "Matemáticas",
  durationMin: 45,
  cognitiveLoad: "high",
  status: "todo",
  createdAt: NOW,
  updatedAt: NOW,
  ...patch,
});

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-cadence",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host, port: Number(port) },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("users/alice/tasks/t1").set(task("t1"));
    await db.doc("public/info").set({ x: 1 });
  });
});

afterAll(async () => {
  await env?.cleanup();
});

describe("firestore.rules", () => {
  it("el propietario puede leer y escribir sus documentos", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertSucceeds(db.doc("users/alice/tasks/t1").get());
    await assertSucceeds(db.doc("users/alice/tasks/t2").set(task("t2")));
    await assertSucceeds(db.doc("users/alice/sessions/s1").set({ taskId: "t1" }));
    await assertSucceeds(db.doc("users/alice/readings/r1").set({ heartRateBpm: 70 }));
  });

  it("otro usuario no puede leer ni escribir", async () => {
    const db = env.authenticatedContext("bob").firestore();
    await assertFails(db.doc("users/alice/tasks/t1").get());
    await assertFails(db.doc("users/alice/tasks/t1").set(task("t1", { title: "Hackeada" })));
    await assertFails(db.doc("users/alice/tasks/t1").delete());
    await assertFails(db.doc("users/alice/tasks/t3").set(task("t3")));
  });

  it("el anónimo (sin sesión) no puede leer ni escribir", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(db.doc("users/alice/tasks/t1").get());
    await assertFails(db.doc("users/alice/tasks/t4").set(task("t4")));
  });

  it("una ruta fuera de users/{uid} está denegada, incluso con sesión", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(db.doc("public/info").get());
    await assertFails(db.doc("public/info").set({ x: 2 }));
    await assertFails(db.doc("otra/coleccion").set({ x: 1 }));
  });
});

describe("firestore.rules: forma de las tareas (CAD-003)", () => {
  const db = () => env.authenticatedContext("alice").firestore();

  it("acepta una tarea válida, con y sin urgent, difficulty y deadline", async () => {
    await assertSucceeds(db().doc("users/alice/tasks/a").set(task("a")));
    await assertSucceeds(db().doc("users/alice/tasks/b").set(task("b", { urgent: true, difficulty: 8, deadline: "2026-12-20T10:00:00Z" })));
    await assertSucceeds(db().doc("users/alice/tasks/c").set(task("c", { urgent: false, difficulty: 1 })));
  });

  it("acepta los bordes de durationMin (5 y 480) y de difficulty (1 y 10)", async () => {
    await assertSucceeds(db().doc("users/alice/tasks/d1").set(task("d1", { durationMin: 5 })));
    await assertSucceeds(db().doc("users/alice/tasks/d2").set(task("d2", { durationMin: 480 })));
    await assertSucceeds(db().doc("users/alice/tasks/d3").set(task("d3", { difficulty: 10 })));
  });

  it("permite actualizar y borrar la tarea propia", async () => {
    await assertSucceeds(db().doc("users/alice/tasks/t1").set(task("t1", { urgent: true, updatedAt: "2026-12-14T10:00:00Z" })));
    await assertSucceeds(db().doc("users/alice/tasks/t1").update({ difficulty: 3 }));
    await assertSucceeds(db().doc("users/alice/tasks/t1").delete());
  });

  it.each([
    ["carga cognitiva inválida", { cognitiveLoad: "extreme" }],
    ["durationMin 4", { durationMin: 4 }],
    ["durationMin 481", { durationMin: 481 }],
    ["durationMin no entero", { durationMin: 30.5 }],
    ["difficulty 0", { difficulty: 0 }],
    ["difficulty 11", { difficulty: 11 }],
    ["difficulty no entera", { difficulty: 5.5 }],
    ["urgent no booleano", { urgent: "sí" }],
    ["estado inválido", { status: "paused" }],
    ["título vacío", { title: "" }],
    ["título de 201 caracteres", { title: "a".repeat(201) }],
    ["campo desconocido", { extra: 1 }],
    ["id distinto del documento", { id: "otro" }],
  ])("rechaza %s", async (_name, patch) => {
    await assertFails(db().doc("users/alice/tasks/x").set(task("x", patch)));
  });

  it("rechaza una tarea sin campos obligatorios", async () => {
    const sinTitulo: Record<string, unknown> = task("y");
    delete sinTitulo.title;
    await assertFails(db().doc("users/alice/tasks/y").set(sinTitulo));
  });

  it("rechaza un update que deja la tarea inválida", async () => {
    await assertFails(db().doc("users/alice/tasks/t1").update({ difficulty: 11 }));
  });

  it("otro usuario no puede escribir una tarea válida en la colección de Alice", async () => {
    await assertFails(env.authenticatedContext("bob").firestore().doc("users/alice/tasks/z").set(task("z")));
  });

  it("un batch con una tarea inválida no escribe ninguna", async () => {
    const fs = db();
    const batch = fs.batch();
    batch.set(fs.doc("users/alice/tasks/ok"), task("ok"));
    batch.set(fs.doc("users/alice/tasks/bad"), task("bad", { difficulty: 99 }));
    await assertFails(batch.commit());
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await ctx.firestore().doc("users/alice/tasks/ok").get();
      if (snap.exists) throw new Error("el batch fallido escribió una tarea");
    });
  });
});

describe("CAD-004: lectura simulada y sesiones por UID", () => {
  const reading = {
    id: "update-1", capturedAt: NOW, source: "simulator", hrvRmssdMs: 42, heartRateBpm: 75,
    sleepMinutes: 390, movementLevel: 0.2,
  };

  it("admite las escrituras propias y aísla tareas, lecturas y sesiones de la otra cuenta", async () => {
    const alice = env.authenticatedContext("alice").firestore();
    const bob = env.authenticatedContext("bob").firestore();
    const path = "users/alice/readings/simulator";
    const session = "users/alice/sessions/s1";
    await assertSucceeds(alice.doc(path).set(reading));
    await assertSucceeds(alice.doc(path).set({ ...reading, id: "update-2", sleepMinutes: 0 }));
    await assertSucceeds(alice.collection("users/alice/readings").get());
    await assertSucceeds(alice.doc(session).set({ id: "s1", taskId: "t1", status: "completed" }));
    await assertFails(bob.doc(path).get());
    await assertFails(bob.collection("users/alice/readings").get());
    await assertFails(bob.doc(path).set(reading));
    await assertFails(bob.doc(session).get());
    await assertFails(bob.doc(session).set({ id: "s1", taskId: "t1", status: "completed" }));
    await assertSucceeds(bob.doc("users/bob/readings/simulator").set(reading));
  });

  it.each([
    { hrvRmssdMs: 1.5 }, { heartRateBpm: 221 }, { sleepMinutes: -1 }, { movementLevel: 1.1 },
    { capturedAt: "ayer" }, { id: "" }, { source: "sensor" }, { unexpected: true },
  ])("rechaza lecturas inválidas en el documento reservado (%j)", async (patch) => {
    const alice = env.authenticatedContext("alice").firestore();
    await assertFails(alice.doc("users/alice/readings/simulator").set({ ...reading, ...patch }));
    await assertSucceeds(alice.doc("users/alice/readings/otro").set({ source: "sensor", heartRateBpm: 70 }));
  });
});
