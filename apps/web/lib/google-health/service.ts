import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createHash, randomBytes } from "node:crypto";
import { exchange, fetchHealth, HealthError, revoke, scopes, seal, unseal, type Config } from "./provider";

export const oauthCookie = "cadence_google_health";
export const cookieContext = "cadence-google-health-oauth";

type OAuthAttempt = {
  uid: string; state: string; verifier: string; revision: string; expires: number; code?: string;
};
type Connection = { revision: string; refresh?: string; attempt?: string };

function admin() {
  return getApps()[0] ?? initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID,
    credential: applicationDefault(),
  });
}

export async function authenticatedUid(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new HealthError(401, "session");
  const auth = getAuth(admin());
  let uid: string;
  try {
    uid = (await auth.verifyIdToken(token, true)).uid;
  } catch {
    throw new HealthError(401, "session");
  }
  const account = await auth.getUser(uid);
  if (!account.providerData.length) throw new HealthError(403, "link-cadence");
  return uid;
}

function refs(uid: string) {
  const db = getFirestore(admin());
  const user = db.collection("users").doc(uid);
  return { db, connection: user.collection("googleHealthPrivate").doc("connection"), reading: user.collection("readings").doc("google-health") };
}

export async function connectionStatus(uid: string) {
  const { connection } = refs(uid);
  return { connected: Boolean((await connection.get()).get("refresh")) };
}

const random = () => randomBytes(32).toString("base64url");
const digest = (value: string) => createHash("sha256").update(value).digest("base64url");

export async function begin(uid: string, config: Config) {
  const { db, connection } = refs(uid);
  const attempt = { uid, state: random(), verifier: random(), expires: Date.now() + 600000 };
  const revision = await db.runTransaction(async tx => {
    const prior = (await tx.get(connection)).data() as Connection | undefined;
    if (prior?.refresh) throw new HealthError(409, "already-connected");
    const revision = prior?.revision ?? random();
    tx.set(connection, { ...prior, revision, attempt: digest(attempt.state) });
    return revision;
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.callback.href, response_type: "code",
    scope: scopes.join(" "), state: attempt.state, access_type: "offline", prompt: "consent",
    code_challenge_method: "S256", code_challenge: digest(attempt.verifier),
  }).toString();
  return { url: url.href, cookie: seal(JSON.stringify({ ...attempt, revision }), config.key, cookieContext) };
}

export function openAttempt(value: string | undefined, config: Config): OAuthAttempt {
  try {
    if (!value) throw new Error();
    const attempt = JSON.parse(unseal(value, config.key, cookieContext)) as OAuthAttempt;
    if (attempt.expires <= Date.now()) throw new Error();
    return attempt;
  } catch {
    throw new HealthError(400, "oauth-state");
  }
}

export async function finish(uid: string, value: string | undefined, config: Config) {
  const attempt = openAttempt(value, config);
  if (attempt.uid !== uid || !attempt.code) throw new HealthError(400, "oauth-state");
  const { db, connection, reading } = refs(uid);
  const revision = random();
  await db.runTransaction(async tx => {
    const current = (await tx.get(connection)).data() as Connection | undefined;
    if (current?.revision !== attempt.revision || current.attempt !== digest(attempt.state)) {
      throw new HealthError(400, "oauth-state");
    }
    tx.set(connection, { revision, ...(current.refresh ? { refresh: current.refresh } : {}) });
  });
  const result = await exchange(config, {
    grant_type: "authorization_code", code: attempt.code, code_verifier: attempt.verifier, redirect_uri: config.callback.href,
  });
  const refresh = result.refresh_token;
  if (!refresh || !scopes.every(scope => result.scope?.split(" ").includes(scope))) {
    if (refresh) await revoke(refresh).catch(() => undefined);
    throw new HealthError(403, "scopes");
  }
  try {
    await db.runTransaction(async tx => {
      const current = (await tx.get(connection)).data() as Connection | undefined;
      if (current?.revision !== revision || current.attempt) throw new HealthError(409, "connection-changed");
      tx.set(connection, { revision: random(), refresh: seal(refresh, config.key, uid) });
      tx.delete(reading);
    });
  } catch (error) {
    // Solo revocar credenciales de una conexión descartada, para no invalidar la existente.
    if (error instanceof HealthError && error.code === "connection-changed") {
      const current = (await connection.get()).get("refresh") as string | undefined;
      if (!current) await revoke(refresh).catch(() => undefined);
    }
    throw error;
  }
}

async function remove(uid: string, revision?: string) {
  const { db, connection, reading } = refs(uid);
  return db.runTransaction(async tx => {
    const current = (await tx.get(connection)).data() as Connection | undefined;
    if (revision !== undefined && current?.revision !== revision) return undefined;
    tx.delete(connection);
    tx.delete(reading);
    return current?.refresh;
  });
}

export async function disconnect(uid: string, config: Config) {
  const token = await remove(uid);
  if (token) {
    try {
      await revoke(unseal(token, config.key, uid));
    } catch { /* La desvinculación local ya se confirmó. */ }
  }
}

export async function synchronize(uid: string, zone: string, config: Config) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    throw new HealthError(400, "zone");
  }
  const now = new Date();
  const { db, connection, reading } = refs(uid);
  const current = (await connection.get()).data() as Connection | undefined;
  if (!current?.refresh) throw new HealthError(409, "disconnected");
  let accessToken: string;
  try {
    accessToken = (await exchange(config, {
      grant_type: "refresh_token", refresh_token: unseal(current.refresh, config.key, uid),
    })).access_token;
  } catch (error) {
    if (error instanceof HealthError && error.code === "revoked") await remove(uid, current.revision);
    throw error;
  }
  const value = await fetchHealth(accessToken, zone, now);
  await db.runTransaction(async tx => {
    const [live, previous] = await Promise.all([tx.get(connection), tx.get(reading)]);
    if (live.get("revision") !== current.revision) throw new HealthError(409, "connection-changed");
    if (String(previous.get("synchronizedAt") ?? "") > value.synchronizedAt) return;
    tx.set(reading, Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)));
  });
}
