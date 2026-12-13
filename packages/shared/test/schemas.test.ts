import { describe, expect, it } from "vitest";
import { BiometricReading, StudySession, Task } from "../src";

const NOW = "2026-12-12T10:00:00Z";
const task = {
  id: "t1",
  title: "Repasar cálculo",
  subject: "Matemáticas",
  durationMin: 45,
  cognitiveLoad: "high",
  status: "todo",
  createdAt: NOW,
  updatedAt: NOW,
};
const session = { id: "s1", taskId: "t1", startedAt: NOW, plannedMin: 25, status: "active" };
const reading = { id: "r1", capturedAt: NOW, source: "simulator", hrvRmssdMs: 52, heartRateBpm: 70, movementLevel: 0.2 };

describe("Task", () => {
  it("acepta una tarea válida, con y sin deadline", () => {
    expect(Task.safeParse(task).success).toBe(true);
    expect(Task.safeParse({ ...task, deadline: "2026-12-20T23:59:00Z" }).success).toBe(true);
  });

  it("acepta urgent y difficulty (CAD-003), ambos opcionales", () => {
    expect(Task.safeParse({ ...task, urgent: true, difficulty: 7 }).success).toBe(true);
    expect(Task.safeParse({ ...task, urgent: false }).success).toBe(true);
    for (const difficulty of [1, 10]) expect(Task.safeParse({ ...task, difficulty }).success).toBe(true);
  });

  it.each([
    ["dificultad 0", { difficulty: 0 }],
    ["dificultad 11", { difficulty: 11 }],
    ["dificultad no entera", { difficulty: 5.5 }],
    ["urgent no booleano", { urgent: "sí" }],
  ])("rechaza %s", (_name, patch) => {
    expect(Task.safeParse({ ...task, ...patch }).success).toBe(false);
  });

  it.each([
    ["título vacío", { title: "" }],
    ["título de 201 caracteres", { title: "a".repeat(201) }],
    ["asignatura vacía", { subject: "" }],
    ["durationMin 4", { durationMin: 4 }],
    ["durationMin 481", { durationMin: 481 }],
    ["durationMin no entero", { durationMin: 30.5 }],
    ["carga cognitiva desconocida", { cognitiveLoad: "extreme" }],
    ["estado desconocido", { status: "paused" }],
    ["deadline inválido", { deadline: "mañana" }],
  ])("rechaza %s", (_name, patch) => {
    expect(Task.safeParse({ ...task, ...patch }).success).toBe(false);
  });

  it.each([
    ["título de 1 carácter", { title: "a" }],
    ["título de 200 caracteres", { title: "a".repeat(200) }],
    ["durationMin 5", { durationMin: 5 }],
    ["durationMin 480", { durationMin: 480 }],
  ])("acepta %s", (_name, patch) => {
    expect(Task.safeParse({ ...task, ...patch }).success).toBe(true);
  });

  it("descarta campos desconocidos en lugar de rechazarlos", () => {
    const parsed = Task.parse({ ...task, extra: 1 });
    expect(parsed).not.toHaveProperty("extra");
  });

  it("informa la ruta del campo inválido", () => {
    const result = Task.safeParse({ ...task, durationMin: 4 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["durationMin"]);
  });
});

describe("StudySession", () => {
  it("admite tiempo efectivo y CCI opcionales dentro de rango", () => {
    expect(StudySession.parse({ ...session, activeSeconds: 0, finalCci: 100 })).toMatchObject({ activeSeconds: 0, finalCci: 100 });
    for (const patch of [{ activeSeconds: -1 }, { activeSeconds: 0.1 }, { finalCci: 101 }, { finalCci: -1 }]) {
      expect(StudySession.safeParse({ ...session, ...patch }).success).toBe(false);
    }
  });
  it("acepta una sesión activa sin endedAt", () => {
    expect(StudySession.safeParse(session).success).toBe(true);
  });

  it("acepta endedAt igual o posterior a startedAt", () => {
    expect(StudySession.safeParse({ ...session, endedAt: NOW }).success).toBe(true);
    expect(StudySession.safeParse({ ...session, endedAt: "2026-12-12T10:25:00Z" }).success).toBe(true);
  });

  it("rechaza endedAt anterior a startedAt, señalando endedAt", () => {
    const result = StudySession.safeParse({ ...session, endedAt: "2026-12-12T09:59:59Z" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["endedAt"]);
  });

  it("rechaza estado desconocido y plannedMin 0", () => {
    expect(StudySession.safeParse({ ...session, status: "paused" }).success).toBe(false);
    expect(StudySession.safeParse({ ...session, plannedMin: 0 }).success).toBe(false);
  });
});

describe("BiometricReading", () => {
  it("acepta una lectura válida, con y sin sleepMinutes", () => {
    expect(BiometricReading.safeParse(reading).success).toBe(true);
    expect(BiometricReading.safeParse({ ...reading, sleepMinutes: 450 }).success).toBe(true);
  });

  it.each([
    ["heartRateBpm 29", { heartRateBpm: 29 }],
    ["heartRateBpm 221", { heartRateBpm: 221 }],
    ["movementLevel -0.01", { movementLevel: -0.01 }],
    ["movementLevel 1.01", { movementLevel: 1.01 }],
    ["hrvRmssdMs 0", { hrvRmssdMs: 0 }],
    ["sleepMinutes 1441", { sleepMinutes: 1441 }],
    ["sleepMinutes negativo", { sleepMinutes: -1 }],
    ["origen desconocido", { source: "manual" }],
  ])("rechaza %s", (_name, patch) => {
    expect(BiometricReading.safeParse({ ...reading, ...patch }).success).toBe(false);
  });

  it.each([
    ["heartRateBpm 30", { heartRateBpm: 30 }],
    ["heartRateBpm 220", { heartRateBpm: 220 }],
    ["movementLevel 0", { movementLevel: 0 }],
    ["movementLevel 1", { movementLevel: 1 }],
    ["sleepMinutes 0", { sleepMinutes: 0 }],
    ["sleepMinutes 1440", { sleepMinutes: 1440 }],
  ])("acepta %s", (_name, patch) => {
    expect(BiometricReading.safeParse({ ...reading, ...patch }).success).toBe(true);
  });
});
