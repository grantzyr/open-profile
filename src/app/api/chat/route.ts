import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { checkBotId } from "botid/server";

import { amaModel } from "@/lib/ai/provider";
import { systemPrompt } from "@/lib/ai/prompts";
import { kbTools, makeMemoryTools } from "@/lib/ai/tools";
import { getMemory } from "@/lib/memory";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";

export const maxDuration = 30;

type ChatBody = {
  messages: UIMessage[];
  sessionId?: string;
};

export async function POST(req: Request) {
  // Block scripted/non-browser calls — production only (BotID needs Vercel).
  if (process.env.NODE_ENV === "production" && (await checkBotId()).isBot) {
    return Response.json({ error: "bot_detected" }, { status: 403 });
  }

  let body: ChatBody;
  try {
    body = (await req.json()) as ChatBody;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return Response.json({ error: "no_messages" }, { status: 400 });
  }

  // Rate limit: 10/min by IP, 50/day by IP AND session (whichever is lower).
  const rate = await checkRateLimit(getClientIp(req), body.sessionId);
  if (!rate.success) {
    const retryAfter = Math.max(1, Math.ceil((rate.reset - Date.now()) / 1000));
    return Response.json(
      {
        error: "rate_limited",
        scope: rate.scope,
        message:
          rate.scope === "minute"
            ? "You're sending messages too fast. Please wait a moment."
            : "You've reached today's question limit. Please come back tomorrow.",
      },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  // Best practice: don't resend past turns' reasoning to the model — keep only the
  // visible text + tool calls/results. The current turn's intra-step reasoning is
  // preserved automatically by streamText's tool loop, not from this history.
  const cleaned = body.messages.map((m) => ({
    ...m,
    parts: m.parts.filter((p) => p.type !== "reasoning"),
  }));
  const modelMessages = await convertToModelMessages(cleaned);

  // Debug: log exactly what we send to the model so compaction can be verified
  // (after a compact, the first message should be the summary, not the full history).
  console.log(
    `[chat] → ${modelMessages.length} msgs to model:`,
    modelMessages.map((m) => {
      const c =
        typeof m.content === "string" ? m.content : JSON.stringify(m.content);
      return `${m.role}: ${c.slice(0, 100)}`;
    }),
  );

  // Per-session memory: read it into the prompt, and give the model session-
  // scoped memory tools (remember/update/delete) so facts can't leak between
  // visitors.
  const sessionId = body.sessionId;
  const memory = sessionId ? await getMemory(sessionId) : [];
  const tools = sessionId
    ? { ...kbTools, ...makeMemoryTools(sessionId) }
    : kbTools;

  const result = streamText({
    model: amaModel(),
    system: systemPrompt({ memory }),
    messages: modelMessages,
    tools,
    stopWhen: stepCountIs(5), // bound the tool-calling loop
    maxOutputTokens: 800,
  });

  // Stream reasoning + tool steps to the client so the UI can show the agent's
  // process (thinking / tool calls), like Claude Code / nanobot. Attach token
  // usage on finish so the client can drive the context-usage ring.
  return result.toUIMessageStreamResponse({
    sendReasoning: true,
    // Mid-stream failures (e.g. OpenRouter 402/credits/rate-limit/outage) surface
    // here; map them to a code the client turns into "temporarily unreachable".
    onError: (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      return /rate.?limit|quota|credit|402|429|503|unavailable|overloaded|timeout|fetch failed|econn/i.test(
        msg,
      )
        ? "provider_unavailable"
        : "error";
    },
    messageMetadata: ({ part }) => {
      // Per-step usage. metadata merges across calls, so the LAST finish-step wins
      // — its inputTokens ≈ the real current context (system + tools + full history
      // incl. this turn's tool calls/results), which is what the next request sends.
      // We use that instead of the finish part's totalUsage, which SUMS every step.
      if (part.type === "finish-step") {
        const u = part.usage;
        if (u) {
          return {
            inputTokens: u.inputTokens,
            outputTokens: u.outputTokens,
            reasoningTokens: u.reasoningTokens,
          };
        }
      }
      return undefined;
    },
  });
}
