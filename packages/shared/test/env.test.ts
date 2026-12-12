import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENV_VARIABLES, EnvError, readClientEnv, readServerEnv } from "../src";

const root = new URL("../../../", import.meta.url);
const full = Object.fromEntries(Object.keys(ENV_VARIABLES).map((k) => [k, `valor-${k}`]));

describe("helper de configuración", () => {
  it("acepta un entorno completo", () => {
    expect(readServerEnv(full).FIREBASE_PROJECT_ID).toBe("valor-FIREBASE_PROJECT_ID");
    expect(readClientEnv(full).NEXT_PUBLIC_FIREBASE_PROJECT_ID).toBe("valor-NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  });

  it("nombra la variable ausente", () => {
    const rest = Object.fromEntries(Object.entries(full).filter(([k]) => k !== "GOOGLE_APPLICATION_CREDENTIALS"));
    expect(() => readServerEnv(rest)).toThrowError(/GOOGLE_APPLICATION_CREDENTIALS/);
    try {
      readServerEnv(rest);
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      expect((e as EnvError).missing).toEqual(["GOOGLE_APPLICATION_CREDENTIALS"]);
    }
  });

  it("trata una variable vacía como ausente y lista todas las que faltan", () => {
    try {
      readServerEnv({ ...full, FIREBASE_PROJECT_ID: "", GOOGLE_APPLICATION_CREDENTIALS: undefined });
      expect.unreachable();
    } catch (e) {
      expect((e as EnvError).missing.sort()).toEqual(["FIREBASE_PROJECT_ID", "GOOGLE_APPLICATION_CREDENTIALS"]);
    }
  });

  it("el cliente solo exige las variables públicas", () => {
    const publicOnly = Object.fromEntries(Object.entries(full).filter(([k]) => k.startsWith("NEXT_PUBLIC_")));
    expect(() => readClientEnv(publicOnly)).not.toThrow();
    expect(() => readServerEnv(publicOnly)).toThrow(EnvError);
  });
});

describe("secretos fuera del repositorio", () => {
  const example = readFileSync(new URL(".env.example", root), "utf8");
  const gitignore = readFileSync(new URL(".gitignore", root), "utf8").split("\n").map((l) => l.trim());

  it(".env.example documenta todas las variables que lee el helper, con comentario y sin valor", () => {
    for (const name of Object.keys(ENV_VARIABLES)) {
      const line = example.split("\n").findIndex((l) => l.startsWith(`${name}=`));
      expect(line, `${name} falta en .env.example`).toBeGreaterThanOrEqual(0);
      expect(example.split("\n")[line]).toBe(`${name}=`);
      expect(example.split("\n")[line - 1]?.startsWith("#"), `${name} necesita un comentario encima`).toBe(true);
    }
  });

  it(".env.example no declara variables que el helper no conoce", () => {
    const declared = example.split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split("=")[0]);
    expect(declared.sort()).toEqual(Object.keys(ENV_VARIABLES).sort());
  });

  it("no hay clave de ningún servicio de IA en el entorno (CAD-003 va sin LLM)", () => {
    expect(Object.keys(ENV_VARIABLES)).not.toContain("LLM_API_KEY");
    expect(example).not.toMatch(/LLM|OPENAI/i);
  });

  it(".gitignore excluye .env, google-services.json y cuentas de servicio", () => {
    expect(gitignore).toContain(".env");
    expect(gitignore).toContain("!.env.example");
    expect(gitignore).toContain("google-services.json");
    expect(gitignore.some((l) => l.includes("service-account") || l.includes("serviceAccount"))).toBe(true);
  });
});
