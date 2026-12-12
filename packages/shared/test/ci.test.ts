import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = new URL("../../../", import.meta.url);
type Step = { run?: string; uses?: string };
type Workflow = { jobs: Record<string, { steps: Step[] }> };

const workflow = parse(readFileSync(new URL(".github/workflows/ci.yml", root), "utf8")) as Workflow;
const runs = (job: string) => (workflow.jobs[job]?.steps ?? []).map((s) => s.run).filter(Boolean);

describe("workflow de CI", () => {
  it("define los tres jobs: node, rules y wear", () => {
    expect(Object.keys(workflow.jobs).sort()).toEqual(["node", "rules", "wear"]);
  });

  it("node ejecuta typecheck, lint, test y el build de la web con lockfile congelado", () => {
    expect(runs("node")).toEqual(expect.arrayContaining([
      "corepack pnpm install --frozen-lockfile",
      "corepack pnpm typecheck",
      "corepack pnpm lint",
      "corepack pnpm test",
      "corepack pnpm --filter @cadence/web build",
    ]));
  });

  it("rules usa Java 21 y ejecuta test:rules", () => {
    expect(runs("rules")).toContain("corepack pnpm test:rules");
    expect(workflow.jobs.rules?.steps.some((s) => s.uses?.startsWith("actions/setup-java"))).toBe(true);
  });

  it("wear usa Java y Android SDK y compila con el script de build de wear", () => {
    const steps = workflow.jobs.wear?.steps ?? [];
    expect(steps.some((s) => s.uses?.startsWith("android-actions/setup-android"))).toBe(true);
    expect(steps.some((s) => s.uses?.startsWith("actions/setup-java"))).toBe(true);
    expect(runs("wear")).toContain("corepack pnpm --filter @cadence/wear build");
  });

  it("los scripts raíz que invoca el CI existen", () => {
    const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as { scripts: Record<string, string> };
    for (const name of ["typecheck", "lint", "test", "test:rules", "build"]) expect(pkg.scripts[name], name).toBeDefined();
  });

  it("los gates del harness cubren los mismos comandos", () => {
    const gates = JSON.parse(readFileSync(new URL(".harness/gates.config.json", root), "utf8")) as { gates: { name: string; cmd?: string }[] };
    const names = gates.gates.map((g) => g.name);
    expect(names).toEqual(["typecheck", "lint", "test", "test:rules", "build", "diff-scope"]);
    for (const g of gates.gates.filter((g) => g.cmd)) expect(g.cmd).toBe(`corepack pnpm ${g.name}`);
  });
});
