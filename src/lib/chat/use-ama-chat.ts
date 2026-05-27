"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";

import {
  clearHistory,
  getSessionId,
  loadHistory,
  saveHistory,
} from "@/lib/chat/session";

// How many of the most recent messages stay verbatim; everything older is folded
// into the summary on compaction.
const KEEP_RECENT = 6;
/** Max context window we drive the usage ring against. */
export const CONTEXT_LIMIT = 40_000;
/** Auto-compact once usage crosses this (the ring's "until auto-compact" point). */
export const AUTO_COMPACT_TOKENS = Math.round(CONTEXT_LIMIT * 0.85); // ~34k

export type DailyUsage = { remaining: number; limit: number; reset: number };
/** A remembered fact + its stable id (used by the "Forget me" dialog). */
export type MemoryFact = { id: string; fact: string };
export type CompactMode = "auto" | "manual";

type CompactMeta = {
  compact: true;
  mode: CompactMode;
  freed: number;
  cutoffId: string;
  contextAfter: number; // estimated context size right after this compaction
};

/** Real token usage attached to a finished assistant turn (see chat route). */
type UsageMeta = {
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
};

/**
 * Context size implied by a finished assistant turn's REAL usage: the last step's
 * prompt (system + tools + full history incl. this turn's tool calls/results) plus
 * the visible, non-reasoning output that gets appended to history for the next
 * request. Reasoning is excluded because the route strips it from sent history.
 */
function usageToContext(meta: UsageMeta | undefined): number | null {
  if (!meta || typeof meta.inputTokens !== "number") return null;
  const visibleOut = Math.max(0, (meta.outputTokens ?? 0) - (meta.reasoningTokens ?? 0));
  return meta.inputTokens + visibleOut;
}

/**
 * The current context size, read from the most recent real measurement: a compact
 * marker's post-compaction estimate, or a finished assistant turn's usage. Returns
 * null if nothing's been measured yet (caller falls back to a char estimate).
 */
function deriveContextTokens(messages: UIMessage[]): number | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (isCompactMarker(m)) {
      const c = (m.metadata as CompactMeta | undefined)?.contextAfter;
      if (typeof c === "number") return c;
      continue;
    }
    if (m.role === "assistant") {
      const c = usageToContext(m.metadata as UsageMeta | undefined);
      if (c != null) return c;
    }
  }
  return null;
}

/** Concatenate the text parts of a UIMessage for display / sizing. */
export function messageText(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

const isCompactMarker = (m: UIMessage) => m.id.startsWith("compact-");

function lastMarker(messages: UIMessage[]): UIMessage | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isCompactMarker(messages[i])) return messages[i];
  }
  return null;
}

const estTokens = (messages: UIMessage[]) =>
  Math.round(messages.reduce((n, m) => n + messageText(m).length, 0) / 4);

/**
 * What we actually send to the model: the latest summary (covering everything up
 * to its cutoff) + every real message after that cutoff. Compaction markers are
 * display-only and never sent. With no marker, it's the whole conversation.
 */
function buildPayload(messages: UIMessage[]): UIMessage[] {
  const real = messages.filter((m) => !isCompactMarker(m));
  const marker = lastMarker(messages);
  if (!marker) return real;
  const cutoffId = (marker.metadata as CompactMeta | undefined)?.cutoffId;
  const idx = cutoffId ? real.findIndex((m) => m.id === cutoffId) : -1;
  const summaryMsg = {
    id: "summary",
    role: "assistant",
    parts: [{ type: "text", text: messageText(marker) }],
  } as UIMessage;
  return [summaryMsg, ...real.slice(idx + 1)];
}

/** Map an error code (set by the transport fetch / server onError) to copy. */
function errorToText(error: Error): string {
  switch (error.message) {
    case "rate_limit":
      return "You've reached the rate limit. Please try again later.";
    case "provider_unavailable":
      return "The service is temporarily unreachable. Please try again later.";
    case "bot":
      return "Verification failed — please refresh the page.";
    default:
      return "Something went wrong. Please try again.";
  }
}

function makeCompactMarker(
  summary: string,
  mode: CompactMode,
  freed: number,
  cutoffId: string,
  contextAfter: number,
): UIMessage {
  return {
    id: `compact-${Date.now()}`,
    role: "assistant",
    parts: [{ type: "text", text: summary }],
    metadata: {
      compact: true,
      mode,
      freed,
      cutoffId,
      contextAfter,
    } satisfies CompactMeta,
  } as UIMessage;
}

/**
 * Wraps `useChat` with this site's session model: per-browser session id, 48h
 * localStorage history, and compaction that keeps the *full* transcript on screen
 * (with a marker at the point compaction happened) but only sends summary + recent
 * exchanges to the model. Context size is estimated from that send payload, so it
 * grows monotonically and only drops on compaction.
 */
export function useAmaChat() {
  const sessionRef = useRef<string>("");
  const messagesRef = useRef<UIMessage[]>([]);
  const pendingSendRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const [usage, setUsage] = useState<DailyUsage | null>(null);
  const [memory, setMemory] = useState<MemoryFact[]>([]);

  const refreshUsage = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/usage?sessionId=${encodeURIComponent(sessionRef.current)}`,
      );
      if (res.ok) setUsage((await res.json()) as DailyUsage);
    } catch {
      // ignore — the ring just won't show the daily count
    }
  }, []);

  // The facts the bot remembers for this session — drives whether the "Forget me"
  // control shows and what the dialog lists. Refreshed after each turn (a
  // `remember` tool call may have added one).
  const refreshMemory = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid) return;
    try {
      const res = await fetch(`/api/memory?sessionId=${encodeURIComponent(sid)}`);
      if (res.ok) {
        setMemory(((await res.json()) as { memories?: MemoryFact[] }).memories ?? []);
      }
    } catch {
      // ignore — the control just won't appear
    }
  }, []);

  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    addToolOutput,
    status,
    stop,
    error,
  } = useChat({
      // Continue automatically once a client-resolved tool (ask_user_question) has
      // its result. The built-in checks the *last step* (via step-start boundaries),
      // so it fires exactly once and won't loop on normal tool turns.
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
      transport: new DefaultChatTransport({
        api: "/api/chat",
        // Turn non-OK responses into a coded error so the UI can show a specific
        // message (our 429 rate limit vs a provider 402/503 outage).
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          const res = await fetch(input, init);
          if (!res.ok) {
            const code =
              res.status === 429
                ? "rate_limit"
                : res.status === 403
                  ? "bot"
                  : res.status === 402 || res.status === 503
                    ? "provider_unavailable"
                    : "error";
            throw new Error(code);
          }
          return res;
        },
        // Send only summary + post-cutoff messages (see buildPayload).
        prepareSendMessagesRequest: ({ messages }) => ({
          body: { messages: buildPayload(messages), sessionId: sessionRef.current },
        }),
      }),
      onFinish: () => {
        void refreshUsage();
        void refreshMemory();
      },
    });

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Resolve session id + hydrate history once, on the client.
  useEffect(() => {
    const sid = getSessionId();
    sessionRef.current = sid;
    const history = loadHistory(sid);
    if (history.length) setMessages(history);
    setReady(true);
    void refreshUsage();
    void refreshMemory();
  }, [setMessages, refreshUsage, refreshMemory]);

  // Persist after hydration so we never clobber stored history with the initial [].
  useEffect(() => {
    if (!ready) return;
    saveHistory(sessionRef.current, messages);
  }, [messages, ready]);

  // After compaction appends the marker, fire the queued send so it appends to the
  // updated list (avoids a setMessages/sendMessage race).
  useEffect(() => {
    if (pendingSendRef.current != null) {
      const t = pendingSendRef.current;
      pendingSendRef.current = null;
      void sendMessage({ text: t });
    }
  }, [messages, sendMessage]);

  /**
   * Fold everything older than the last KEEP_RECENT_TURNS exchanges into a summary
   * (folding any prior summary) and append a display-only marker at the *current*
   * end — i.e. where the compaction happened. Returns the new list, or null if
   * there's nothing new to compact / it failed.
   */
  const compactMessages = useCallback(
    async (current: UIMessage[], mode: CompactMode): Promise<UIMessage[] | null> => {
      const real = current.filter((m) => !isCompactMarker(m));
      const keptStart = Math.max(0, real.length - KEEP_RECENT);
      const prior = lastMarker(current);
      const priorCutoffId = (prior?.metadata as CompactMeta | undefined)?.cutoffId;
      const priorCutoffIdx = priorCutoffId
        ? real.findIndex((m) => m.id === priorCutoffId)
        : -1;
      if (keptStart <= priorCutoffIdx + 1) return null; // nothing new to fold

      const toSummarize = real.slice(priorCutoffIdx + 1, keptStart);
      if (toSummarize.length === 0) return null;

      const priorSummary = prior ? messageText(prior) : "";
      const summarizeInput: UIMessage[] = priorSummary
        ? [
            {
              id: "prev-summary",
              role: "assistant",
              parts: [{ type: "text", text: `Earlier summary: ${priorSummary}` }],
            } as UIMessage,
            ...toSummarize,
          ]
        : toSummarize;

      const res = await fetch("/api/compact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: summarizeInput,
          sessionId: sessionRef.current,
        }),
      });
      if (!res.ok) return null;
      const { summary, usage } = (await res.json()) as {
        summary?: string;
        usage?: { inputTokens?: number; outputTokens?: number };
      };
      if (!summary) return null;

      const cutoffId = real[keptStart - 1]!.id;
      // Freed ≈ what the summarized slice shed (its prompt tokens − the summary's
      // output tokens). Subtract from the current real context for an interim
      // estimate; the next real turn replaces it with the true measurement.
      const freed = Math.max(0, (usage?.inputTokens ?? 0) - (usage?.outputTokens ?? 0));
      const currentContext =
        deriveContextTokens(current) ?? estTokens(buildPayload(current));
      const contextAfter = Math.max(0, currentContext - freed);
      return [
        ...current,
        makeCompactMarker(summary, mode, freed, cutoffId, contextAfter),
      ];
    },
    [],
  );

  const send = useCallback(
    async (text: string) => {
      const t = text.trim();
      if (!t) return;

      const current = messagesRef.current;
      const currentContext =
        deriveContextTokens(current) ?? estTokens(buildPayload(current));
      if (currentContext > AUTO_COMPACT_TOKENS) {
        setCompacting(true);
        try {
          const next = await compactMessages(current, "auto");
          if (next) {
            pendingSendRef.current = t; // sent by the effect after state applies
            setMessages(next);
            setCompacting(false);
            return;
          }
        } catch {
          // fall through to a normal send if compaction fails
        }
        setCompacting(false);
      }

      void sendMessage({ text: t });
    },
    [sendMessage, setMessages, compactMessages],
  );

  const compactNow = useCallback(async () => {
    if (compacting) return;
    setCompacting(true);
    try {
      const next = await compactMessages(messagesRef.current, "manual");
      if (next) setMessages(next);
    } catch {
      // ignore
    } finally {
      setCompacting(false);
      void refreshUsage();
    }
  }, [compacting, compactMessages, setMessages, refreshUsage]);

  // Edit a previously-sent user message: drop it and everything after, then
  // re-send the new text (the queued-send effect fires once truncation applies).
  const editMessage = useCallback(
    (id: string, newText: string) => {
      const t = newText.trim();
      if (!t) return;
      const current = messagesRef.current;
      const idx = current.findIndex((m) => m.id === id);
      if (idx < 0) return;
      pendingSendRef.current = t;
      setMessages(current.slice(0, idx));
    },
    [setMessages],
  );

  // Answer an ask_user_question tool call; the result is fed back and the model
  // continues automatically (see sendAutomaticallyWhen above).
  const answerQuestion = useCallback(
    (toolCallId: string, answer: string) => {
      addToolOutput({
        tool: "ask_user_question",
        toolCallId,
        output: { answer },
      });
    },
    [addToolOutput],
  );

  // Clear wipes only the visible conversation (messages + stored history). The
  // session id is KEPT (so the daily quota can't be reset) and the bot's memory
  // is LEFT intact — wiping memory is a separate, explicit action (forgetMe).
  const clear = useCallback(() => {
    clearHistory(sessionRef.current);
    setMessages([]);
  }, [setMessages]);

  // Forget specific remembered facts (by their id). Leaves the conversation
  // untouched. No-op if nothing is selected.
  const removeMemories = useCallback(
    async (ids: string[]) => {
      const sid = sessionRef.current;
      if (!sid || ids.length === 0) return;
      const drop = new Set(ids);
      setMemory((cur) => cur.filter((m) => !drop.has(m.id))); // optimistic
      try {
        await fetch(`/api/memory?sessionId=${encodeURIComponent(sid)}`, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids }),
        });
      } catch {
        // ignore — refreshMemory reconciles state below
      }
      void refreshMemory();
    },
    [refreshMemory],
  );

  // Sized from the most recent REAL usage (last step's prompt tokens + visible
  // output), which captures system prompt, tool schemas, and tool results that a
  // char estimate misses. Falls back to a char estimate only before the first
  // measurement. Reasoning is excluded (it's stripped from sent history), so this
  // stays stable and drops on compaction.
  const contextTokens = useMemo(
    () => deriveContextTokens(messages) ?? estTokens(buildPayload(messages)),
    [messages],
  );

  return {
    messages,
    send,
    clear,
    memory,
    memoryCount: memory.length,
    removeMemories,
    refreshMemory,
    editMessage,
    regenerate,
    answerQuestion,
    status,
    stop,
    errorText: error ? errorToText(error) : null,
    ready,
    compacting,
    contextTokens,
    contextLimit: CONTEXT_LIMIT,
    autoCompactTokens: AUTO_COMPACT_TOKENS,
    usage,
    compactNow,
  };
}
