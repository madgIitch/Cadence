import { describe, expect, it } from "vitest";
import { allJsonSchemas, toJsonSchema } from "../src";

describe("JSON Schema", () => {
  it("genera un esquema de objeto por cada modelo compartido", () => {
    const schemas = allJsonSchemas();
    expect(Object.keys(schemas).sort()).toEqual(["BiometricReading", "StudySession", "Task"]);
    for (const schema of Object.values(schemas)) expect(schema.type).toBe("object");
  });

  it("refleja campos, obligatoriedad y rangos de Task", () => {
    const task = toJsonSchema("Task");
    expect(Object.keys(task.properties ?? {}).sort()).toEqual(
      ["cognitiveLoad", "createdAt", "deadline", "difficulty", "durationMin", "id", "status", "subject", "title", "updatedAt", "urgent"],
    );
    expect(task.required).not.toContain("deadline");
    expect(task.required).not.toContain("urgent");
    expect(task.required).not.toContain("difficulty");
    expect(task.properties?.difficulty).toMatchObject({ type: "integer", minimum: 1, maximum: 10 });
    expect(task.properties?.urgent).toMatchObject({ type: "boolean" });
    expect(task.required).toContain("title");
    expect(task.properties?.durationMin).toMatchObject({ type: "integer", minimum: 5, maximum: 480 });
    expect(task.properties?.cognitiveLoad).toMatchObject({ enum: ["high", "medium", "mechanical"] });
  });

  it("refleja los rangos de BiometricReading", () => {
    const reading = toJsonSchema("BiometricReading");
    expect(reading.properties?.heartRateBpm).toMatchObject({ minimum: 30, maximum: 220 });
    expect(reading.properties?.movementLevel).toMatchObject({ minimum: 0, maximum: 1 });
    expect(reading.required).not.toContain("sleepMinutes");
  });
});
