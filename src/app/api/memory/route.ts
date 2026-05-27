import { clearMemory, deleteMemory, getMemory } from "@/lib/memory";
import { checkSupportRateLimit, getClientIp } from "@/lib/ratelimit";

/** The facts the bot currently remembers for this session (newest first, with ids). */
export async function GET(req: Request) {
  if (!(await checkSupportRateLimit(getClientIp(req)))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const sessionId = new URL(req.url).searchParams.get("sessionId");
  if (!sessionId) {
    return Response.json({ error: "no_session" }, { status: 400 });
  }
  const memories = await getMemory(sessionId);
  return Response.json({ count: memories.length, memories });
}

/**
 * Forget memory. With a JSON body `{ ids: string[] }`, drops just those facts
 * (the "Forget me" dialog's selective delete); with no/empty ids, wipes all
 * memory. Never touches the conversation history.
 */
export async function DELETE(req: Request) {
  if (!(await checkSupportRateLimit(getClientIp(req)))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const sessionId = new URL(req.url).searchParams.get("sessionId");
  if (!sessionId) {
    return Response.json({ error: "no_session" }, { status: 400 });
  }

  let ids: string[] | undefined;
  try {
    const body = (await req.json()) as { ids?: unknown };
    if (Array.isArray(body?.ids)) {
      ids = body.ids.filter((v): v is string => typeof v === "string");
    }
  } catch {
    // no/invalid body → wipe everything
  }

  if (ids && ids.length) {
    const kept = await deleteMemory(sessionId, ids);
    return Response.json({ ok: true, count: kept.length });
  }
  await clearMemory(sessionId);
  return Response.json({ ok: true, count: 0 });
}
