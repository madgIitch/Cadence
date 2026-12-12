import { z } from "zod";
import { Baseline } from "./cci";
import { BiometricReading } from "./schemas";

export const HealthSnapshot = z.object({
  source: z.literal("sensor"),
  provider: z.literal("google-health"),
  synchronizedAt: z.iso.datetime(),
  observedDate: z.iso.date().optional(),
  stepsDate: z.iso.date().optional(),
  expiresAt: z.iso.datetime().optional(),
  steps: z.number().int().nonnegative().optional(),
  hrvRmssdMs: z.number().positive().optional(),
  heartRateBpm: z.number().min(30).max(220).optional(),
  sleepMinutes: z.number().int().min(0).max(1440).optional(),
  movementLevel: z.number().min(0).max(1).optional(),
  baselineDays: z.number().int().min(0).max(14),
  baseline: Baseline.optional(),
  missing: z.array(z.enum(["hrv", "pulse", "movement", "baseline"])),
});
export type HealthSnapshot = z.infer<typeof HealthSnapshot>;

export function realReading(snapshot: HealthSnapshot, now: Date) {
  if (!snapshot.baseline || snapshot.missing.length || !snapshot.expiresAt ||
      Date.parse(snapshot.expiresAt) <= now.getTime()) return undefined;
  const reading = BiometricReading.safeParse({
    ...snapshot,
    id: snapshot.synchronizedAt,
    capturedAt: snapshot.synchronizedAt,
  });
  return reading.success ? { reading: reading.data, baseline: snapshot.baseline } : undefined;
}
