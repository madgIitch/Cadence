import { readFileSync } from "node:fs";
import { computeCci, HealthSnapshot, planTasks, realReading } from "@cadence/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeHealth, type HealthData } from "../lib/google-health/observations";
import { fetchHealth, seal, unseal } from "../lib/google-health/provider";

const fixtureDir = new URL("../../../packages/shared/fixtures/", import.meta.url);
const fixture = JSON.parse(readFileSync(new URL("google-health-plan.json", fixtureDir), "utf8"));
const plans = JSON.parse(readFileSync(new URL("cci-scenarios.json", fixtureDir), "utf8"));
const now = new Date("2026-12-14T09:00:00Z");
const tz = "Europe/Madrid";
const civil = (day: number) => ({ year: 2026, month: 12, day });
const points: HealthData = {
  hrv: [7, 8, 9, 10, 11, 12, 13, 14].map((day, i) => ({
    dailyHeartRateVariability: { date: civil(day), averageHeartRateVariabilityMilliseconds: i === 7 ? 42 : 36 + i * 2 },
  })),
  pulse: [7, 8, 9, 10, 11, 12, 13, 14].map((day, i) => ({
    dailyRestingHeartRate: { date: civil(day), beatsPerMinute: i === 7 ? "66" : String(60 + i) },
  })),
  steps: [{ civilStartTime: { date: civil(13) }, steps: { countSum: "0" } }],
  sleep: [{ sleep: {
    interval: { endTime: "2026-12-14T06:00:00Z" },
    metadata: { processed: true, mainSleep: true }, summary: { minutesAsleep: "0" },
  } }],
};

afterEach(() => vi.unstubAllGlobals());

describe("Google Health", () => {
  it("usa la mediana de días emparejados previos, distingue ceros y reproduce el plan", () => {
    const normalized = normalizeHealth(points, now, tz);
    expect(normalized).toEqual({ ...fixture.snapshot, synchronizedAt: now.toISOString(), expiresAt: "2026-12-15T23:00:00.000Z" });
    const data = realReading(normalized, now)!;
    const cci = computeCci(data.reading, { baseline: data.baseline });
    expect(cci).toMatchObject({ cci: fixture.cci, state: fixture.state });
    expect(planTasks(plans.tasks, cci, plans.nowIso)).toEqual(plans.scenarios.find(
      (sample: { expected: { state: string } }) => sample.expected.state === fixture.state,
    ).expectedPlan);
    expect(realReading(HealthSnapshot.parse(fixture.snapshot), new Date(fixture.snapshot.expiresAt))).toBeUndefined();
  });

  it("distingue falta de pasos y de historial, admite sueño ausente y usa la fecha civil", () => {
    const incomplete = normalizeHealth({ ...points, hrv: points.hrv.slice(1), steps: [], sleep: [] }, now, tz);
    expect(incomplete.missing).toEqual(["movement", "baseline"]);
    expect(incomplete.sleepMinutes).toBeUndefined();
    expect(realReading(incomplete, now)).toBeUndefined();

    const adjusted = normalizeHealth({
      ...points, sleep: [],
      steps: [{ civilStartTime: { date: civil(13) }, steps: { countSum: "1500" } }],
    }, new Date("2026-12-13T23:30:00Z"), tz);
    expect(adjusted.observedDate).toBe("2026-12-14");
    expect(adjusted.movementLevel).toBe(0.15);
    expect(realReading(adjusted, now)?.reading.sleepMinutes).toBeUndefined();
  });

  it("consulta los contratos v4, pagina el resultado y conserva fechas y unidades", async () => {
    const mocked = vi.fn(async (url: URL, init: RequestInit) => {
      expect(init.headers).toMatchObject({ authorization: "Bearer mock" });
      if (url.pathname.endsWith("/steps/dataPoints:dailyRollUp")) {
        expect(JSON.parse(String(init.body))).toMatchObject({ dataSourceFamily: "users/me/dataSourceFamilies/google-wearables" });
        return Response.json({ rollupDataPoints: points.steps });
      }
      if (url.pathname.endsWith("/sleep/dataPoints:reconcile")) return Response.json({ dataPoints: points.sleep });
      if (url.pathname.includes("variability")) {
        return Response.json(url.searchParams.get("pageToken") === "next"
          ? { dataPoints: points.hrv.slice(4) } : { dataPoints: points.hrv.slice(0, 4), nextPageToken: "next" });
      }
      expect(url.pathname).toContain("daily-resting-heart-rate");
      return Response.json({ dataPoints: points.pulse });
    });
    vi.stubGlobal("fetch", mocked);
    expect(await fetchHealth("mock", tz, now)).toEqual(normalizeHealth(points, now, tz));
    expect(mocked).toHaveBeenCalledTimes(5);
  });

  it("vincula el cifrado al contexto de la cuenta", () => {
    const key = Buffer.alloc(32, 4);
    const value = seal("refresh-token", key, "alice");
    expect(value).not.toContain("refresh-token");
    expect(unseal(value, key, "alice")).toBe("refresh-token");
    expect(() => unseal(value, key, "bob")).toThrow();
  });
});
