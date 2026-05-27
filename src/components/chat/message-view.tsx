"use client";

import { useState } from "react";
import type { UIMessage } from "ai";
import { ChevronRight, History } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Streamdown } from "streamdown";

import { cn } from "@/lib/utils";

/**
 * Assistant turns render as a vertical timeline (not bubbles): one node per part,
 * in the order the model produced them. Nodes land in the timeline only once they
 * finish — the live "in progress" affordance is the single WorkingIndicator line
 * shown below the turn (Claude Code style). Exceptions: the final response streams
 * in live. Dot colors: gray = static content (thinking / response), green = tool
 * succeeded, red = tool failed.
 */

type Part = UIMessage["parts"][number];

type ToolPartLike = {
  type: string;
  toolName?: string;
  toolCallId?: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
};

type ToolMeta = { verb: string; label: string; summary: (output: unknown) => string };

const TOOL_META: Record<string, ToolMeta> = {
  get_profile: { verb: "Read", label: "Profile", summary: (o) => `${count(o, "facts")} facts` },
  search_publications: {
    verb: "Search",
    label: "Publications",
    summary: (o) => `${num(o, "count")} publications`,
  },
  get_publication: {
    verb: "View",
    label: "Publication details",
    summary: (o) => {
      const r = o as { found?: boolean; publication?: { title?: string }; id?: string };
      if (r?.found === false) return `${r.id ?? "publication"} not found`;
      return r?.publication?.title ?? "1 publication";
    },
  },
  get_news: { verb: "Check", label: "News", summary: (o) => `${num(o, "count")} news` },
  search_interests: {
    verb: "Search",
    label: "Interests",
    summary: (o) => `${num(o, "count")} interests`,
  },
  remember: {
    verb: "Remember",
    label: "",
    summary: (o) => {
      const r = (o as { fact?: string })?.fact;
      return r ? `“${r}”` : "saved";
    },
  },
  update_memory: {
    verb: "Update",
    label: "memory",
    summary: (o) => {
      const r = o as { ok?: boolean; fact?: string };
      if (r?.ok === false) return "not found";
      return r?.fact ? `“${r.fact}”` : "updated";
    },
  },
  delete_memory: {
    verb: "Forget",
    label: "memory",
    summary: () => "forgotten",
  },
};

function num(o: unknown, key: string): number {
  const v = (o as Record<string, unknown>)?.[key];
  return typeof v === "number" ? v : 0;
}
function count(o: unknown, key: string): number {
  const v = (o as Record<string, unknown>)?.[key];
  return Array.isArray(v) ? v.length : 0;
}
function isToolPart(part: Part): boolean {
  return part.type === "dynamic-tool" || part.type.startsWith("tool-");
}

// ── Timeline scaffolding ─────────────────────────────────────────────────────

function Row({
  color,
  isLast,
  children,
}: {
  color: string;
  isLast: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5">
      <div className="flex w-2.5 flex-col items-center">
        <span className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", color)} />
        {!isLast && <span className="mt-1 w-px flex-1 bg-border" />}
      </div>
      <div className="min-w-0 flex-1 pb-3">{children}</div>
    </div>
  );
}

function ToolNode({ part }: { part: ToolPartLike }) {
  const [open, setOpen] = useState(false);
  const name = part.type === "dynamic-tool" ? part.toolName ?? "tool" : part.type.slice(5);
  const meta: ToolMeta = TOOL_META[name] ?? { verb: "Run", label: name, summary: () => "" };
  const summary = part.state === "output-error" ? "failed" : meta.summary(part.output);

  return (
    <div className="group/tool">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex cursor-pointer items-center gap-1.5 text-left text-sm"
      >
        <span>
          <span className="font-semibold">{meta.verb}</span>
          {meta.label ? ` ${meta.label}` : ""}
        </span>
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover/tool:opacity-100",
            open && "rotate-90 opacity-100",
          )}
        />
      </button>
      <div className="text-[0.72rem] text-muted-foreground">{summary}</div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="overflow-hidden"
          >
            <div className="mt-1 space-y-1 rounded-lg border border-border/60 bg-background/40 px-2 py-1.5 font-mono text-[0.7rem] break-words text-muted-foreground">
              {part.input != null && (
                <pre className="whitespace-pre-wrap">→ {JSON.stringify(part.input)}</pre>
              )}
              {part.output != null && (
                <pre className="whitespace-pre-wrap">← {JSON.stringify(part.output)}</pre>
              )}
              {part.errorText && (
                <pre className="whitespace-pre-wrap text-red-500">{part.errorText}</pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReasoningBody({ text, streaming }: { text: string; streaming?: boolean }) {
  return (
    <div className="mt-1 border-l-2 border-border/60 pl-2 text-[0.78rem] leading-relaxed whitespace-pre-wrap text-muted-foreground italic">
      {text}
      {streaming && (
        <motion.span
          aria-hidden
          className="ml-0.5 inline-block not-italic"
          animate={{ opacity: [1, 0] }}
          transition={{ duration: 0.7, repeat: Infinity, repeatType: "reverse" }}
        >
          ▍
        </motion.span>
      )}
    </div>
  );
}

/**
 * Thinking node: shown live (expanded) while its reasoning streams AND for the
 * rest of the turn (turnStreaming) so it doesn't collapse mid-turn — collapsing
 * mid-turn shrinks the content and makes the auto-scroll bounce. Once the turn is
 * done it collapses to an expandable label.
 */
function ThinkingNode({
  text,
  streaming,
  turnStreaming,
}: {
  text: string;
  streaming: boolean;
  turnStreaming: boolean;
}) {
  const [open, setOpen] = useState(false);
  const live = streaming || turnStreaming;
  const expanded = live || open;
  return (
    <div className="text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="group/think flex cursor-pointer items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>{streaming ? "Thinking…" : "Thinking"}</span>
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 opacity-0 transition group-hover/think:opacity-100",
            expanded && "rotate-90",
            open && "opacity-100",
          )}
        />
      </button>
      {live ? (
        <ReasoningBody text={text} streaming={streaming} />
      ) : (
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="overflow-hidden"
            >
              <ReasoningBody text={text} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

/**
 * Human-in-the-loop question: renders the model's options as buttons (plus a
 * free-text "Other"). Picking one feeds the answer back so the model continues.
 */
function AskQuestion({
  part,
  onAnswer,
}: {
  part: ToolPartLike;
  onAnswer?: (toolCallId: string, answer: string) => void;
}) {
  const input = part.input as { question?: string; options?: string[] } | undefined;
  const output = part.output as { answer?: string } | undefined;
  const answered = part.state === "output-available";
  const [showOther, setShowOther] = useState(false);
  const [other, setOther] = useState("");

  const submit = (a: string) => {
    const v = a.trim();
    if (v && part.toolCallId) onAnswer?.(part.toolCallId, v);
  };

  return (
    <div className="rounded-xl border border-border/60 bg-background/40 p-3 text-sm">
      <p className="text-foreground">{input?.question}</p>
      {answered ? (
        <p className="mt-1.5 text-[0.8rem] text-muted-foreground">
          You chose: <span className="text-foreground">{output?.answer}</span>
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-1.5">
          {(input?.options ?? []).map((opt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => submit(opt)}
              className="cursor-pointer rounded-lg border border-border/60 px-3 py-1.5 text-left text-[0.85rem] transition-colors hover:border-foreground/40 hover:bg-muted"
            >
              {opt}
            </button>
          ))}
          {showOther ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(other);
              }}
              className="flex gap-2"
            >
              <input
                autoFocus
                value={other}
                onChange={(e) => setOther(e.target.value)}
                placeholder="Type your answer…"
                className="flex-1 rounded-lg border border-border/60 bg-background px-3 py-1.5 text-[0.85rem] outline-none focus:border-foreground/40"
              />
              <button
                type="submit"
                disabled={!other.trim()}
                className="cursor-pointer rounded-lg bg-foreground px-3 py-1.5 text-[0.85rem] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Send
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowOther(true)}
              className="cursor-pointer rounded-lg border border-dashed border-border/60 px-3 py-1.5 text-left text-[0.85rem] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
            >
              Other…
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Divider for compacted history ────────────────────────────────────────────

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`;
  return `${n}`;
}

export function CompactSummary({
  text,
  mode,
  freed,
}: {
  text: string;
  mode: "auto" | "manual";
  freed: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-1 flex flex-col gap-1 self-stretch">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex cursor-pointer items-center gap-1.5 self-start text-sm text-muted-foreground italic transition-colors hover:text-foreground"
      >
        <History className="size-3.5 not-italic" />
        Compacted chat · {mode} · {formatTokens(freed)} tokens freed
        <ChevronRight
          className={cn("size-3.5 not-italic transition-transform", open && "rotate-90")}
        />
      </button>
      {open && (
        <div className="self-start rounded-lg bg-muted/60 px-2 py-1.5 text-[0.72rem] text-muted-foreground">
          <p>Conversation was compacted to free up context.</p>
          {text && <p className="mt-1 whitespace-pre-wrap">{text}</p>}
        </div>
      )}
    </div>
  );
}

// ── The timeline ─────────────────────────────────────────────────────────────

type Node =
  | { kind: "thinking"; text: string; streaming: boolean }
  | { kind: "text"; text: string }
  | { kind: "ask"; part: ToolPartLike }
  | { kind: "tool"; part: ToolPartLike; error: boolean };

function computeNodes(message: UIMessage, streaming: boolean): Node[] {
  const orig = message.parts;
  const nodes: Node[] = [];
  orig.forEach((part, j) => {
    const isLastOrig = j === orig.length - 1;
    const active = streaming && isLastOrig && (part as { state?: string }).state !== "done";
    if (part.type === "reasoning") {
      // Show reasoning live while it streams (auto-expanded), then collapse to an
      // expandable "Thinking" node.
      if (!part.text) return;
      nodes.push({ kind: "thinking", text: part.text, streaming: active });
    } else if (part.type === "text") {
      if (part.text) nodes.push({ kind: "text", text: part.text }); // streams live
    } else if (part.type === "tool-ask_user_question") {
      // Always shown — its "awaiting" state is the interactive question.
      nodes.push({ kind: "ask", part: part as ToolPartLike });
    } else if (isToolPart(part)) {
      const tp = part as ToolPartLike;
      // Only show a tool node once it has finished (output or error).
      if (tp.state !== "output-available" && tp.state !== "output-error") return;
      nodes.push({ kind: "tool", part: tp, error: tp.state === "output-error" });
    }
  });
  return nodes;
}

/** Whether an assistant turn has any visible timeline node yet — lets the list
 *  skip an empty wrapper (and its gap) while only reasoning is streaming. */
export function hasTimelineContent(message: UIMessage, streaming: boolean): boolean {
  return computeNodes(message, streaming).length > 0;
}

export function MessageView({
  message,
  streaming,
  onAnswer,
}: {
  message: UIMessage;
  streaming: boolean;
  onAnswer?: (toolCallId: string, answer: string) => void;
}) {
  const nodes = computeNodes(message, streaming);

  return (
    <div className="flex w-full flex-col">
      {nodes.map((node, i) => {
        const isLast = i === nodes.length - 1;
        if (node.kind === "ask") {
          return (
            <Row key={i} color="bg-muted-foreground/50" isLast={isLast}>
              <AskQuestion part={node.part} onAnswer={onAnswer} />
            </Row>
          );
        }
        if (node.kind === "thinking") {
          return (
            <Row key={i} color="bg-muted-foreground/50" isLast={isLast}>
              <ThinkingNode
                text={node.text}
                streaming={node.streaming}
                turnStreaming={streaming}
              />
            </Row>
          );
        }
        if (node.kind === "text") {
          return (
            <Row key={i} color="bg-muted-foreground/50" isLast={isLast}>
              <div className="text-sm text-foreground">
                <Streamdown className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  {node.text}
                </Streamdown>
              </div>
            </Row>
          );
        }
        return (
          <Row key={i} color={node.error ? "bg-red-500" : "bg-green-500"} isLast={isLast}>
            <ToolNode part={node.part} />
          </Row>
        );
      })}
    </div>
  );
}
