import { GoogleHealthEnv } from "@cadence/shared";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { localDate, normalizeHealth, shiftDay, type HealthData } from "./observations";

const tokenEndpoint = "https://oauth2.googleapis.com/token";
const apiBase = "https://health.googleapis.com/v4/users/me/dataTypes/";
export const scopes = ["health_metrics_and_measurements", "sleep", "activity_and_fitness"]
  .map(name => `https://www.googleapis.com/auth/googlehealth.${name}.readonly`);

export class HealthError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}

export function googleConfig() {
  const result = GoogleHealthEnv.safeParse(process.env);
  if (!result.success) return undefined;
  const env = result.data;
  const key = Buffer.from(env.GOOGLE_HEALTH_TOKEN_KEY, "base64");
  try {
    const callback = new URL(env.GOOGLE_HEALTH_REDIRECT_URI);
    if (key.length !== 32 || callback.pathname !== "/api/salud/callback" || callback.search || callback.hash) return undefined;
    if (callback.protocol !== "https:" &&
      !(callback.protocol === "http:" && ["localhost", "127.0.0.1"].includes(callback.hostname))) return undefined;
    return { clientId: env.GOOGLE_HEALTH_CLIENT_ID, clientSecret: env.GOOGLE_HEALTH_CLIENT_SECRET, callback, key };
  } catch {
    return undefined;
  }
}
export type Config = NonNullable<ReturnType<typeof googleConfig>>;

export function seal(value: string, key: Buffer, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(value: string, key: Buffer, context: string) {
  const payload = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, payload.subarray(0, 12))
    .setAAD(Buffer.from(context)).setAuthTag(payload.subarray(12, 28));
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString("utf8");
}

export async function exchange(config: Config, params: Record<string, string>) {
  const response = await fetch(tokenEndpoint, {
    method: "POST",
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json() as { access_token?: string; refresh_token?: string; scope?: string; error?: string };
  if (!response.ok || !result.access_token) {
    throw new HealthError(response.status === 400 && result.error === "invalid_grant" ? 401 : 502,
      response.status === 400 && result.error === "invalid_grant" ? "revoked" : "google");
  }
  return { ...result, access_token: result.access_token };
}

export async function revoke(token: string) {
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST", body: new URLSearchParams({ token }), signal: AbortSignal.timeout(5000),
  });
}

async function pages<T>(token: string, type: string, params: URLSearchParams, rollup?: object) {
  const data: T[] = [];
  let pageToken: string | undefined;
  const method = rollup ? "dailyRollUp" : "reconcile";
  do {
    const url = new URL(`${type}/dataPoints:${method}`, apiBase);
    url.search = params.toString();
    if (pageToken && !rollup) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, {
      method: rollup ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, ...(rollup ? { "content-type": "application/json" } : {}) },
      body: rollup && JSON.stringify({ ...rollup, pageToken }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new HealthError(502, response.status === 401 ? "auth-google" : "google");
    const page = await response.json() as { dataPoints?: T[]; rollupDataPoints?: T[]; nextPageToken?: string };
    data.push(...(rollup ? page.rollupDataPoints ?? [] : page.dataPoints ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return data;
}

const wearables = "users/me/dataSourceFamilies/google-wearables";

export async function fetchHealth(token: string, zone: string, now: Date) {
  const today = localDate(now, zone);
  const tomorrow = shiftDay(today, 1);
  const yesterday = shiftDay(today, -1);
  const before = shiftDay(today, -15);
  const dateQuery = (key: string) => new URLSearchParams({
    filter: `${key}.date >= "${before}" AND ${key}.date < "${tomorrow}"`,
    dataSourceFamily: wearables,
  });
  function civil(day: string) {
    const [year, month, dayOfMonth] = day.split("-").map(Number);
    return { date: { year, month, day: dayOfMonth }, time: { hours: 0 } };
  }
  const [hrv, pulse, sleep, steps] = await Promise.all([
    pages<HealthData["hrv"][number]>(token, "daily-heart-rate-variability", dateQuery("daily_heart_rate_variability")),
    pages<HealthData["pulse"][number]>(token, "daily-resting-heart-rate", dateQuery("daily_resting_heart_rate")),
    pages<HealthData["sleep"][number]>(token, "sleep", new URLSearchParams({
      filter: `sleep.interval.civil_end_time >= "${yesterday}T00:00:00" AND sleep.interval.civil_end_time < "${tomorrow}T00:00:00"`,
      dataSourceFamily: wearables,
    })),
    pages<HealthData["steps"][number]>(token, "steps", new URLSearchParams(), {
      range: { start: civil(shiftDay(today, -2)), end: civil(today) },
      windowSizeDays: 1, dataSourceFamily: wearables,
    }),
  ]);
  return normalizeHealth({ hrv, pulse, sleep, steps }, now, zone);
}
