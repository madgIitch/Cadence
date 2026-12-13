import { z } from "zod";

/** Carga cognitiva de una tarea: define en qué estado de energía se puede planificar. */
export const CognitiveLoad = z.enum(["high", "medium", "mechanical"]);
export type CognitiveLoad = z.infer<typeof CognitiveLoad>;

export const TaskStatus = z.enum(["todo", "in_progress", "done", "skipped"]);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const SessionStatus = z.enum(["active", "completed", "interrupted"]);
export type SessionStatus = z.infer<typeof SessionStatus>;

export const ReadingSource = z.enum(["sensor", "simulator"]);
export type ReadingSource = z.infer<typeof ReadingSource>;

/** Fecha-hora ISO-8601 en UTC (`2026-12-12T10:00:00Z`). La conversión a `Timestamp` de Firestore es cosa del borde de datos. */
const isoDateTime = z.iso.datetime();

/** Dificultad que puntúa el estudiante, de 1 (trivial) a 10 (muy exigente). Se traduce a `CognitiveLoad` con `loadFromDifficulty`. */
export const Difficulty = z.number().int().min(1).max(10);
export type Difficulty = z.infer<typeof Difficulty>;

export const Task = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  durationMin: z.number().int().min(5).max(480),
  cognitiveLoad: CognitiveLoad,
  deadline: isoDateTime.optional(),
  /** Marcada urgente por el estudiante, aunque no tenga deadline. */
  urgent: z.boolean().optional(),
  /** Dificultad 1–10 que puntuó el estudiante; `cognitiveLoad` se deriva de ella. */
  difficulty: Difficulty.optional(),
  status: TaskStatus,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
});
export type Task = z.infer<typeof Task>;

export const StudySession = z
  .object({
    id: z.string().min(1),
    taskId: z.string().min(1),
    startedAt: isoDateTime,
    endedAt: isoDateTime.optional(),
    plannedMin: z.number().int().min(1).max(480),
    activeSeconds: z.number().int().min(0).max(2147483647).optional(),
    finalCci: z.number().int().min(0).max(100).optional(),
    status: SessionStatus,
  })
  .refine((s) => s.endedAt === undefined || Date.parse(s.endedAt) >= Date.parse(s.startedAt), {
    path: ["endedAt"],
    message: "endedAt no puede ser anterior a startedAt",
  });
export type StudySession = z.infer<typeof StudySession>;

export const BiometricReading = z.object({
  id: z.string().min(1),
  capturedAt: isoDateTime,
  source: ReadingSource,
  hrvRmssdMs: z.number().positive(),
  heartRateBpm: z.number().min(30).max(220),
  sleepMinutes: z.number().min(0).max(1440).optional(),
  movementLevel: z.number().min(0).max(1),
});
export type BiometricReading = z.infer<typeof BiometricReading>;

/** Esquemas exportados como JSON Schema y contrastados con los data classes de Kotlin. */
export const modelSchemas = { Task, StudySession, BiometricReading } as const;
export type ModelName = keyof typeof modelSchemas;

/** Resumen efímero. Nunca se usa como lectura de CCI. */
export const LiveSummary = z.strictObject({
  sessionId: z.string().min(1).max(128),
  capturedAt: z.iso.datetime(),
  source: z.enum(["sensor", "simulator"]),
  heartRateBpm: z.number().positive().max(300).optional(),
  moving: z.boolean().optional(),
}).refine(value => value.heartRateBpm !== undefined || value.moving !== undefined);
export type LiveSummary = z.infer<typeof LiveSummary>;
