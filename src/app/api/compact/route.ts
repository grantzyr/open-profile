import { generateText, type UIMessage } from "ai";
import { checkBotId } from "botid/server";

import { amaModel } from "@/lib/ai/provider";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";

export const maxDuration = 30;

function textOf(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

/**
 * Summarize an older slice of the conversation into a compact summary. The client
 * calls this when a session's history grows past a threshold, then replaces the
 * old messages with the returned summary — bounding token cost on later turns
 * while keeping everything client-side.
 *
 * The transcript is passed as a single instruction (not as chat `messages`) so the
 * model summarizes it instead of trying to continue the conversation.
 */
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production" && (await checkBotId()).isBot) {
    return Response.json({ error: "bot_detected" }, { status: 403 });
  }

  let messages: UIMessage[];
  let sessionId: string | undefined;
  try {
    ({ messages, sessionId } = (await req.json()) as {
      messages: UIMessage[];
      sessionId?: string;
    });
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  // Compaction calls the model too, so it counts toward the daily budget
  // (by IP and session, whichever is lower).
  const rate = await checkRateLimit(getClientIp(req), sessionId);
  if (!rate.success) {
    return Response.json({ error: "rate_limited", scope: rate.scope }, { status: 429 });
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ summary: "" });
  }

  const transcript = messages
    .map((m) => `${m.role === "user" ? "Visitor" : "Assistant"}: ${textOf(m)}`)
    .filter((line) => line.trim().length > "Assistant: ".length)
    .join("\n");

  const { text, usage } = await generateText({
    model: amaModel(),
    prompt: [
      "Summarize the following conversation between a website visitor and an assistant.",
      "Preserve the visitor's questions, anything they shared about themselves, and the key facts/answers needed to continue.",
      "Be concise (a few sentences or short bullets) and factual. Do NOT answer or continue the conversation — only summarize.",
      "",
      "--- CONVERSATION ---",
      transcript,
      "--- END ---",
      "",
      "Summary:",
    ].join("\n"),
    maxOutputTokens: 400,
  });

  // Return usage so the client can estimate how much context the compaction frees
  // (≈ summarized-input tokens − summary-output tokens) until the next real turn.
  return Response.json({
    summary: text,
    usage: {
      inputTokens: usage?.inputTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
    },
  });
}
