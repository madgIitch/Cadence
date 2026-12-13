import { expect, it } from "vitest";
import { currentSummary } from "../lib/live";

it("oculta datos caducados, incompletos o de procedencia desconocida", () => {
  const capturedAt = "2026-12-13T10:00:00Z";
  const now = Date.parse(capturedAt);
  const data = { sessionId: "a", capturedAt, source: "simulator", moving: false };
  expect(currentSummary(data, now + 30000)).toEqual(data);
  expect(currentSummary(data, now + 30001)).toBeUndefined();
  expect(currentSummary(data, now - 6000)).toBeUndefined();
  for (const patch of [{ source: "x" }, { moving: undefined }, { heartRateBpm: 0 }, { raw: [] }]) {
    expect(currentSummary({ ...data, ...patch }, now)).toBeUndefined();
  }
});
