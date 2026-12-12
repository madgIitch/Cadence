import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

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
    await db.doc("users/alice/tasks/t1").set({ title: "Tarea de Alice" });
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
    await assertSucceeds(db.doc("users/alice/tasks/t2").set({ title: "Nueva" }));
    await assertSucceeds(db.doc("users/alice/sessions/s1").set({ taskId: "t1" }));
    await assertSucceeds(db.doc("users/alice/readings/r1").set({ heartRateBpm: 70 }));
  });

  it("otro usuario no puede leer ni escribir", async () => {
    const db = env.authenticatedContext("bob").firestore();
    await assertFails(db.doc("users/alice/tasks/t1").get());
    await assertFails(db.doc("users/alice/tasks/t1").set({ title: "Hackeada" }));
    await assertFails(db.doc("users/alice/tasks/t3").set({ title: "Nueva" }));
  });

  it("el anónimo (sin sesión) no puede leer ni escribir", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(db.doc("users/alice/tasks/t1").get());
    await assertFails(db.doc("users/alice/tasks/t4").set({ title: "Nueva" }));
  });

  it("una ruta fuera de users/{uid} está denegada, incluso con sesión", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(db.doc("public/info").get());
    await assertFails(db.doc("public/info").set({ x: 2 }));
    await assertFails(db.doc("otra/coleccion").set({ x: 1 }));
  });
});
