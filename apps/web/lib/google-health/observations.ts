import { HealthSnapshot } from "@cadence/shared";

type Civil = { year?: number; month?: number; day?: number };
type Daily = { date?: Civil };
type Vitals = {
  dailyHeartRateVariability?: Daily & { averageHeartRateVariabilityMilliseconds?: number };
  dailyRestingHeartRate?: Daily & { beatsPerMinute?: string };
};
type Sleep = { sleep?: {
  interval?: { endTime?: string };
  metadata?: { processed?: boolean; mainSleep?: boolean };
  summary?: { minutesAsleep?: string };
} };
type Steps = { civilStartTime?: { date?: Civil }; steps?: { countSum?: string } };

export function localDate(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(date);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function civilDate(value?: Civil) {
  if (!value?.year || !value.month || !value.day) return undefined;
  const date = [String(value.year).padStart(4, "0"), String(value.month).padStart(2, "0"), String(value.day).padStart(2, "0")].join("-");
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(`${date}T`) ? date : undefined;
}

function localMidnight(day: string, zone: string) {
  // La fecha local cruza la medianoche una sola vez en la ventana, incluso al cambiar la hora.
  const utc = Date.parse(`${day}T00:00:00Z`);
  let lo = utc - 48 * 3600000;
  let hi = utc + 48 * 3600000;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (localDate(new Date(mid), zone) < day) lo = mid + 1;
    else hi = mid;
  }
  return new Date(lo).toISOString();
}

function number(value: number | string | undefined, min: number, max: number, integer = false) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value))) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max && (!integer || Number.isSafeInteger(parsed))
    ? parsed : undefined;
}

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return (ordered[mid]! + ordered[Math.floor((ordered.length - 1) / 2)]!) / 2;
}

export function normalizeHealth(data: { hrv: Vitals[]; pulse: Vitals[]; sleep: Sleep[]; steps: Steps[] }, now: Date, zone: string) {
  const today = localDate(now, zone);
  const yesterday = shiftDay(today, -1);
  const daily = new Map<string, { hrv?: number; pulse?: number }>();
  for (const point of data.hrv) {
    const item = point.dailyHeartRateVariability;
    const day = civilDate(item?.date);
    const hrv = number(item?.averageHeartRateVariabilityMilliseconds, Number.MIN_VALUE, Infinity);
    if (day && day <= today && hrv !== undefined) daily.set(day, { ...daily.get(day), hrv });
  }
  for (const point of data.pulse) {
    const item = point.dailyRestingHeartRate;
    const day = civilDate(item?.date);
    const pulse = number(item?.beatsPerMinute, 30, 220, true);
    if (day && day <= today && pulse !== undefined) daily.set(day, { ...daily.get(day), pulse });
  }
  const observation = [today, yesterday].find(day => {
    const pair = daily.get(day);
    return pair?.hrv !== undefined && pair.pulse !== undefined;
  });
  const forDay = observation ?? today;
  const current = daily.get(forDay);
  const historyStart = shiftDay(forDay, -14);
  const pairs = [...daily].flatMap(([day, pair]) =>
    day >= historyStart && day < forDay && pair.hrv !== undefined && pair.pulse !== undefined
      ? [{ hrv: pair.hrv, pulse: pair.pulse }] : []);
  const baseline = pairs.length >= 7 ? {
    hrvRmssdMs: median(pairs.map(pair => pair.hrv)),
    restingHeartRateBpm: median(pairs.map(pair => pair.pulse)),
  } : undefined;

  const stepsDate = observation && shiftDay(observation, -1);
  const steps = stepsDate ? number(
    data.steps.find(item => civilDate(item.civilStartTime?.date) === stepsDate)?.steps?.countSum,
    0, Number.MAX_SAFE_INTEGER, true,
  ) : undefined;
  const sleep = observation ? data.sleep.map(point => point.sleep).filter(item => {
    const end = item?.interval?.endTime && Date.parse(item.interval.endTime);
    return item?.metadata?.processed === true && item.metadata.mainSleep === true &&
      typeof end === "number" && Number.isFinite(end) && end <= now.getTime() && localDate(new Date(end), zone) === observation;
  }).sort((a, b) => Date.parse(b!.interval!.endTime!) - Date.parse(a!.interval!.endTime!))[0] : undefined;

  const missing: HealthSnapshot["missing"] = [];
  if (!observation) {
    if (current?.hrv === undefined) missing.push("hrv");
    if (current?.pulse === undefined) missing.push("pulse");
  }
  if (steps === undefined) missing.push("movement");
  if (!baseline) missing.push("baseline");

  return HealthSnapshot.parse({
    source: "sensor", provider: "google-health", synchronizedAt: now.toISOString(),
    observedDate: observation, stepsDate,
    expiresAt: observation && localMidnight(shiftDay(observation, 2), zone),
    hrvRmssdMs: current?.hrv, heartRateBpm: current?.pulse,
    sleepMinutes: number(sleep?.summary?.minutesAsleep, 0, 1440, true),
    steps, movementLevel: steps === undefined ? undefined : Math.min(1, steps / 10000),
    baseline, baselineDays: pairs.length, missing,
  });
}

export type HealthData = Parameters<typeof normalizeHealth>[0];
