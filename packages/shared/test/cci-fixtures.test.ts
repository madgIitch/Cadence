import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CCI_MODEL_VERSION, computeCci, planTasks } from "../src";

type Fixture = {
  modelVersion: string;
  nowIso: string;
  tasks: unknown[];
  scenarios: {
    id: string;
    name: string;
    reading: unknown;
    expected: { cci: number; state: string; zone: string; recommendedBlockMin: number };
    expectedPlan: unknown;
  }[];
};

const fixture = JSON.parse(readFileSync(new URL("../fixtures/cci-scenarios.json", import.meta.url), "utf8")) as Fixture;

describe("escenarios dorados (fixtures/cci-scenarios.json)", () => {
  it("están ligados a la versión actual del modelo (si cambian los parámetros, hay que regenerarlos)", () => {
    expect(fixture.modelVersion).toBe(CCI_MODEL_VERSION);
  });

  it("incluye los cuatro presets de CAD-004 con la zona esperada", () => {
    expect(fixture.scenarios.map((s) => [s.name, s.expected.state])).toEqual([
      ["Descansado", "peak"],
      ["Post-clase", "maintenance"],
      ["Noche sin dormir", "recovery"],
      ["Estrés examen", "recovery"],
    ]);
  });

  for (const scenario of fixture.scenarios) {
    it(`${scenario.name}: el motor reproduce el CCI y el plan esperados`, () => {
      const result = computeCci(scenario.reading);
      expect(result).toMatchObject(scenario.expected);
      expect(planTasks(fixture.tasks, result, fixture.nowIso)).toEqual(scenario.expectedPlan);
    });
  }

  it("Estrés examen propone respiración guiada y Noche sin dormir descanso", () => {
    const plans = Object.fromEntries(fixture.scenarios.map((s) => [s.id, (s.expectedPlan as { recovery?: unknown }).recovery]));
    expect(plans["estres-examen"]).toEqual({ action: "guided_breathing", minutes: 5 });
    expect(plans["noche-sin-dormir"]).toEqual({ action: "rest", minutes: 15 });
  });
});
