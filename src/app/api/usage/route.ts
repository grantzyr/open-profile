import {
  DAILY_LIMIT,
  checkSupportRateLimit,
  getClientIp,
  getDailyRemaining,
} from "@/lib/ratelimit";

/** Read-only daily request budget for the context-ring tooltip (no consumption). */
export async function GET(req: Request) {
  const ip = getClientIp(req);
  if (!(await checkSupportRateLimit(ip))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const sessionId = new URL(req.url).searchParams.get("sessionId") ?? undefined;
  const { remaining, reset } = await getDailyRemaining(ip, sessionId);
  return Response.json({ remaining, limit: DAILY_LIMIT, reset });
}
