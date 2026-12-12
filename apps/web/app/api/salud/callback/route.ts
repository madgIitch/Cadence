import { NextRequest, NextResponse } from "next/server";
import { googleConfig, seal } from "../../../../lib/google-health/provider";
import { cookieContext, oauthCookie, openAttempt } from "../../../../lib/google-health/service";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  const config = googleConfig();
  if (!config) return new NextResponse(null, { status: 503 });
  const result = new URL("/salud", config.callback);
  try {
    const attempt = openAttempt(request.cookies.get(oauthCookie)?.value, config);
    const query = request.nextUrl.searchParams;
    if (attempt.state !== query.get("state")) throw new Error();
    const code = query.get("code");
    if (!code || query.has("error")) {
      result.searchParams.set("google", "denied");
      return NextResponse.redirect(result, 303);
    }
    result.searchParams.set("google", "finish");
    const response = NextResponse.redirect(result, 303);
    response.cookies.set(oauthCookie, seal(JSON.stringify({ ...attempt, code }), config.key, cookieContext), {
      httpOnly: true, secure: config.callback.protocol === "https:", sameSite: "lax", path: "/api/salud",
      maxAge: Math.ceil((attempt.expires - Date.now()) / 1000),
    });
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    result.searchParams.set("google", "invalid");
    return NextResponse.redirect(result, 303);
  }
}
