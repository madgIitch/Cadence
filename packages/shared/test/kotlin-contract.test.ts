import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allJsonSchemas, type JsonSchema } from "../src";

const KOTLIN_FILE = new URL("../../../apps/wear/app/src/main/kotlin/app/cadence/wear/model/Models.kt", import.meta.url);

type KotlinField = { name: string; type: string; nullable: boolean };

/** Extrae `data class X(val a: T, val b: T? = null)` del fuente Kotlin. */
export function parseDataClasses(source: string): Record<string, KotlinField[]> {
  const classes: Record<string, KotlinField[]> = {};
  for (const match of source.matchAll(/data class (\w+)\s*\(([^)]*)\)/g)) {
    const [, name, body] = match;
    classes[name!] = [...body!.matchAll(/val (\w+)\s*:\s*([\w<>]+)(\?)?/g)].map((f) => ({
      name: f[1]!,
      type: f[2]!,
      nullable: f[3] === "?",
    }));
  }
  return classes;
}

/** Extrae `enum class X { @SerialName("a") A, ... }` con los valores serializados. */
export function parseEnums(source: string): Record<string, string[]> {
  const enums: Record<string, string[]> = {};
  for (const match of source.matchAll(/enum class (\w+)\s*\{([\s\S]*?)\n\}/g)) {
    enums[match[1]!] = [...match[2]!.matchAll(/@SerialName\("([^"]+)"\)/g)].map((m) => m[1]!);
  }
  return enums;
}

const PRIMITIVES: Record<string, string> = { string: "String", integer: "Int", number: "Double", boolean: "Boolean" };

function expectedKotlinType(prop: Record<string, unknown>, enums: Record<string, string[]>): (t: string) => boolean {
  if (Array.isArray(prop.enum)) {
    return (t) => JSON.stringify(enums[t]) === JSON.stringify(prop.enum);
  }
  const wanted = PRIMITIVES[String(prop.type)];
  return (t) => t === wanted;
}

describe("contrato Kotlin ↔ JSON Schema", () => {
  const source = readFileSync(KOTLIN_FILE, "utf8");
  const classes = parseDataClasses(source);
  const enums = parseEnums(source);

  for (const [model, schema] of Object.entries(allJsonSchemas() as Record<string, JsonSchema>)) {
    it(`${model}: los campos, tipos y opcionalidad coinciden`, () => {
      const fields = classes[model];
      expect(fields, `Falta el data class ${model} en Models.kt`).toBeDefined();
      const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
      const required = new Set(schema.required ?? []);

      expect(fields!.map((f) => f.name).sort()).toEqual(Object.keys(props).sort());
      for (const field of fields!) {
        const prop = props[field.name]!;
        expect(field.nullable, `${model}.${field.name}: nullable en Kotlin ⇔ opcional en el esquema`).toBe(!required.has(field.name));
        expect(expectedKotlinType(prop, enums)(field.type), `${model}.${field.name}: tipo Kotlin ${field.type} no encaja con el esquema`).toBe(true);
      }
    });
  }

  it("detecta un campo que diverge (el test de contrato no es vacuo)", () => {
    const broken = source.replace("val durationMin: Int", "val durationMinutes: Int");
    const fields = parseDataClasses(broken)["Task"]!.map((f) => f.name);
    const props = Object.keys((allJsonSchemas().Task.properties ?? {}) as object);
    expect(fields.sort()).not.toEqual(props.sort());
  });
});
