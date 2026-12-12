import { z } from "zod";
import { modelSchemas, type ModelName } from "./schemas";

export type JsonSchema = {
  type?: string;
  properties?: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
};

/** JSON Schema (draft 2020-12) de un modelo compartido. */
export function toJsonSchema(name: ModelName): JsonSchema {
  return z.toJSONSchema(modelSchemas[name], { io: "input" }) as JsonSchema;
}

export function allJsonSchemas(): Record<ModelName, JsonSchema> {
  return {
    Task: toJsonSchema("Task"),
    StudySession: toJsonSchema("StudySession"),
    BiometricReading: toJsonSchema("BiometricReading"),
  };
}
