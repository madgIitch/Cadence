import { describe, expect, it } from "vitest";
import { DIFFICULTY_LOAD_MAX, DURATION_BY_LOAD, durationFromDifficulty, loadFromDifficulty } from "../src";

describe("loadFromDifficulty", () => {
  it.each([
    [1, "mechanical"],
    [DIFFICULTY_LOAD_MAX.mechanical, "mechanical"],
    [DIFFICULTY_LOAD_MAX.mechanical + 1, "medium"],
    [DIFFICULTY_LOAD_MAX.medium, "medium"],
    [DIFFICULTY_LOAD_MAX.medium + 1, "high"],
    [10, "high"],
  ])("la dificultad %i es %s", (d, load) => {
    expect(loadFromDifficulty(d)).toBe(load);
  });

  it("los bordes literales son 1-3, 4-7 y 8-10", () => {
    expect([1, 3, 4, 7, 8, 10].map(loadFromDifficulty)).toEqual(["mechanical", "mechanical", "medium", "medium", "high", "high"]);
  });

  it.each([0, 11, -1, 4.5, Number.NaN, "5", null, undefined])("rechaza %s", (d) => {
    expect(() => loadFromDifficulty(d)).toThrow();
  });
});

describe("durationFromDifficulty", () => {
  it("devuelve 15, 30 o 45 según la carga", () => {
    expect([1, 3].map(durationFromDifficulty)).toEqual([15, 15]);
    expect([4, 7].map(durationFromDifficulty)).toEqual([30, 30]);
    expect([8, 10].map(durationFromDifficulty)).toEqual([45, 45]);
    expect(Object.values(DURATION_BY_LOAD)).toEqual([15, 30, 45]);
  });

  it("rechaza dificultades inválidas", () => {
    expect(() => durationFromDifficulty(0)).toThrow();
    expect(() => durationFromDifficulty(11)).toThrow();
  });
});
