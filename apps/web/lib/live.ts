import { LiveSummary } from "@cadence/shared";

export function currentSummary(data: unknown, now: number): LiveSummary | undefined {
  const parsed = LiveSummary.safeParse(data);
  if (!parsed.success) return;
  const age = now - Date.parse(parsed.data.capturedAt);
  if (age >= -5000 && age <= 30000) return parsed.data;
}
