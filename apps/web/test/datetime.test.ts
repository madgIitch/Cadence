import { describe, expect, it } from "vitest";
import { isoToLocal, localToIso, toIsoUtc } from "../lib/datetime";

describe("datetime", () => {
  it("toIsoUtc quita los milisegundos", () => {
    expect(toIsoUtc(new Date("2026-12-14T09:00:00.123Z"))).toBe("2026-12-14T09:00:00Z");
  });

  it("ida y vuelta entre ISO y datetime-local", () => {
    const iso = "2026-12-20T10:30:00Z";
    expect(localToIso(isoToLocal(iso))).toBe(iso);
  });

  it("vacío o inválido da cadena vacía", () => {
    expect(localToIso("")).toBe("");
    expect(localToIso("no es fecha")).toBe("");
    expect(isoToLocal(undefined)).toBe("");
    expect(isoToLocal("basura")).toBe("");
  });
});
