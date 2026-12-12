import { NextRequest, NextResponse } from "next/server";
import { googleConfig, HealthError } from "../../../lib/google-health/provider";
import { authenticatedUid, begin, connectionStatus, disconnect, finish, oauthCookie, synchronize } from "../../../lib/google-health/service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const config = googleConfig();
  if (!config) return NextResponse.json({ error: "setup" }, { status: 503 });
  try {
    const uid = await authenticatedUid(request);
    const body = await request.json() as { action?: string; zone?: string };
    switch (body.action) {
      case "status":
        return NextResponse.json(await connectionStatus(uid));
      case "connect": {
        const { url, cookie } = await begin(uid, config);
        const response = NextResponse.json({ url });
        response.cookies.set(oauthCookie, cookie, {
          httpOnly: true, secure: config.callback.protocol === "https:", sameSite: "lax", path: "/api/salud", maxAge: 600,
        });
        return response;
      }
      case "finish": {
        await finish(uid, request.cookies.get(oauthCookie)?.value, config);
        const response = NextResponse.json({ connected: true });
        response.cookies.set(oauthCookie, "", { path: "/api/salud", maxAge: 0 });
        return response;
      }
      case "sync":
        if (typeof body.zone !== "string" || !body.zone) throw new HealthError(400, "zone");
        await synchronize(uid, body.zone, config);
        return NextResponse.json({ connected: true });
      case "disconnect": {
        await disconnect(uid, config);
        const response = NextResponse.json({ connected: false });
        response.cookies.set(oauthCookie, "", { path: "/api/salud", maxAge: 0 });
        return response;
      }
      default:
        throw new HealthError(400, "action");
    }
  } catch (error) {
    const failure = error instanceof HealthError ? error : new HealthError(502, "google");
    return NextResponse.json({ error: failure.code }, { status: failure.status });
  }
}
