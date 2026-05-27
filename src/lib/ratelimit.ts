import { Ratelimit } from "@upstash/ratelimit";

import { redis } from "@/lib/redis";

/**
 * Two sliding-window limits per identifier (IP): 10 requests/minute and
 * 50 requests/day. The minute window is checked first so a burst that trips it
 * doesn't also burn the daily budget.
 */
const perMinute = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "60 s"),
  prefix: "ama:rl:min",
  analytics: false,
});

export const DAILY_LIMIT = 50;

const perDay = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(DAILY_LIMIT, "1 d"),
  prefix: "ama:rl:day",
  analytics: false,
});

/**
 * Lightweight per-IP limit for the cheap state endpoints (memory, usage). These
 * don't call the model, so they're NOT BotID-protected (they're polled on load /
 * each turn, and a challenge would add latency). This just caps how fast a script
 * can hammer Redis — separate from, and not consuming, the daily question budget.
 */
const perMinuteSupport = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, "60 s"),
  prefix: "ama:rl:support",
  analytics: false,
});

/** True if this IP is under the support-endpoint rate limit (60/min). */
export async function checkSupportRateLimit(ip: string): Promise<boolean> {
  const { success } = await perMinuteSupport.limit(ip);
  return success;
}

/**
 * Daily remaining WITHOUT consuming — the more restrictive of the IP and the
 * session counts (whichever is lower), so the ring shows the real headroom.
 */
export async function getDailyRemaining(
  ip: string,
  sessionId?: string,
): Promise<{ remaining: number; reset: number }> {
  const ipR = await perDay.getRemaining(ip);
  if (!sessionId) return { remaining: ipR.remaining, reset: ipR.reset };
  const sR = await perDay.getRemaining(sessionId);
  return ipR.remaining <= sR.remaining
    ? { remaining: ipR.remaining, reset: ipR.reset }
    : { remaining: sR.remaining, reset: sR.reset };
}

export type RateResult =
  | { success: true }
  | { success: false; scope: "minute" | "day"; reset: number };

/**
 * 10/min (by IP, anti-burst) + 50/day checked against BOTH the IP and the session
 * id — blocked when either is exhausted (i.e. limited by whichever is lower).
 */
export async function checkRateLimit(
  ip: string,
  sessionId?: string,
): Promise<RateResult> {
  const minute = await perMinute.limit(ip);
  if (!minute.success) return { success: false, scope: "minute", reset: minute.reset };

  const dayIp = await perDay.limit(ip);
  if (!dayIp.success) return { success: false, scope: "day", reset: dayIp.reset };

  if (sessionId) {
    const daySession = await perDay.limit(sessionId);
    if (!daySession.success)
      return { success: false, scope: "day", reset: daySession.reset };
  }

  return { success: true };
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
