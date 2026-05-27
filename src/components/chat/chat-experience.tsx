"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, ArrowUp, RotateCw, Trash2, UserX, X } from "lucide-react";
import type { UIMessage } from "ai";

import { cn } from "@/lib/utils";
import { messageText, useAmaChat } from "@/lib/chat/use-ama-chat";
import { useScrollToBottom } from "@/lib/chat/use-scroll-to-bottom";
import {
  CompactSummary,
  MessageView,
  hasTimelineContent,
} from "@/components/chat/message-view";
import { UserBubble } from "@/components/chat/user-bubble";
import { WorkingIndicator } from "@/components/chat/working-indicator";
import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import { ContextRing } from "@/components/chat/context-ring";
import {
  ConfirmDialog,
  IconTip,
  MemoryDialog,
} from "@/components/chat/chat-controls";

// Constrain the conversation + input to a comfortable, aligned column (~65%).
const COLUMN = "w-[65%] max-sm:w-[92%]";

// Starter questions shown above the input only when there's no history yet;
// clicking one sends it immediately.
const SUGGESTIONS = [
  "What's their recent research direction?",
  "What are their latest publications?",
];

/** Shown only when there's no history yet — replaces the old "Ask me anything 👋". */
function NewIntro() {
  return (
    <div className="m-auto flex max-w-md flex-col gap-5 py-10 text-center">
      <div className="space-y-1 text-lg leading-relaxed text-foreground">
        <p>Glad you&apos;re curious about me.</p>
      </div>
      <div className="space-y-1 text-sm leading-relaxed text-muted-foreground">
        <p>Ask me anything here.</p>
        <p>About my work, research, or background.</p>
      </div>
    </div>
  );
}

export function ChatExperience({
  active,
  onClose,
}: {
  active: boolean;
  onClose: () => void;
}) {
  const {
    messages,
    send,
    clear,
    memory,
    removeMemories,
    refreshMemory,
    editMessage,
    regenerate,
    answerQuestion,
    status,
    errorText,
    ready,
    compacting,
    contextTokens,
    contextLimit,
    autoCompactTokens,
    usage,
    compactNow,
  } = useAmaChat();
  const [text, setText] = useState("");
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const { containerRef, endRef, isAtBottom, scrollToBottom } = useScrollToBottom();
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const lastId = messages.length ? messages[messages.length - 1]!.id : null;

  // Focus the input on open. Scroll position is preserved across open/close (the
  // panel stays mounted); the scroll hook re-pins to bottom only when at bottom.
  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    send(text);
    setText("");
  };

  return (
    // pt clears the sticky header (z-10) that stays visible on top of this overlay.
    <div className="flex h-full flex-col pt-11">
      {/* Top bar: privacy note centered; clear/close pinned to the right. z-20 so
          its hover tooltips paint above the scrolling conversation below. */}
      <div className="relative z-20 flex shrink-0 items-center justify-center px-12 py-2">
        <p className="truncate text-center text-[0.72rem] text-muted-foreground">
          I don&apos;t store any personal data — this chat lives only in your
          browser and is cleared after 48h.
        </p>
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          <IconTip label="Manage what the assistant remembers about you">
            <button
              type="button"
              onClick={() => {
                void refreshMemory();
                setMemoryOpen(true);
              }}
              aria-label="Manage memory"
              className="flex cursor-pointer items-center justify-center rounded-md p-1 text-foreground/50 transition-colors hover:text-foreground"
            >
              <UserX className="size-[18px]" strokeWidth={1.5} />
            </button>
          </IconTip>
          <IconTip label="Clear this conversation">
            <button
              type="button"
              onClick={() => setClearOpen(true)}
              aria-label="Clear conversation"
              className="flex cursor-pointer items-center justify-center rounded-md p-1 text-foreground/50 transition-colors hover:text-foreground"
            >
              <Trash2 className="size-[18px]" strokeWidth={1.5} />
            </button>
          </IconTip>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="flex cursor-pointer items-center justify-center rounded-md p-1 text-foreground/50 transition-colors hover:text-foreground"
          >
            <X className="size-5" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Scrollable conversation, centered column. */}
      <div
        ref={containerRef}
        className="relative flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4"
      >
        <div className={cn("flex flex-1 flex-col gap-2 py-4", COLUMN)}>
          {!ready ? (
            <ChatSkeleton />
          ) : messages.length === 0 ? (
            <NewIntro />
          ) : (
            <>
              {messages.map((m: UIMessage) => {
                if (m.role === "assistant" && m.id.startsWith("compact-")) {
                  const meta = (m.metadata ?? {}) as {
                    mode?: "auto" | "manual";
                    freed?: number;
                  };
                  return (
                    <CompactSummary
                      key={m.id}
                      text={messageText(m)}
                      mode={meta.mode ?? "auto"}
                      freed={meta.freed ?? 0}
                    />
                  );
                }
                const isStreamingMsg = status === "streaming" && m.id === lastId;
                if (
                  m.role === "assistant" &&
                  !hasTimelineContent(m, isStreamingMsg)
                ) {
                  return null;
                }
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 34 }}
                    className={cn(
                      "flex w-full flex-col",
                      m.role === "user" ? "items-end" : "items-start",
                    )}
                  >
                    {m.role === "user" ? (
                      <UserBubble
                        text={messageText(m)}
                        onEdit={busy ? undefined : (t) => editMessage(m.id, t)}
                      />
                    ) : (
                      <div className="group/asst w-full max-w-[92%]">
                        <MessageView
                          message={m}
                          streaming={isStreamingMsg}
                          onAnswer={answerQuestion}
                        />
                        {!isStreamingMsg && (
                          <div className="mt-0.5 flex opacity-0 transition-opacity group-hover/asst:opacity-100">
                            <button
                              type="button"
                              onClick={() => regenerate({ messageId: m.id })}
                              disabled={busy}
                              aria-label="Regenerate response"
                              className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.72rem] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                            >
                              <RotateCw className="size-3" strokeWidth={1.75} />
                              Regenerate
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
              {compacting && (
                <span className="self-start text-[0.72rem] text-muted-foreground">
                  Summarizing earlier messages…
                </span>
              )}
              {busy && <WorkingIndicator />}
              {errorText && !busy && messages.length > 0 && (
                <div className="flex items-center gap-2 self-start text-[0.8rem] text-foreground italic">
                  <span>{errorText}</span>
                  <button
                    type="button"
                    onClick={() => regenerate()}
                    className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground not-italic transition-colors hover:text-foreground"
                  >
                    <RotateCw className="size-3" strokeWidth={1.75} />
                    Retry
                  </button>
                </div>
              )}
            </>
          )}
          {/* bottom sentinel for the scroll-to-bottom hook */}
          <div ref={endRef} className="h-px w-full shrink-0" />
        </div>
      </div>

      {/* Scroll-to-bottom button — shown when the user has scrolled up. */}
      {ready && messages.length > 0 && !isAtBottom && (
        <div className="pointer-events-none relative flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            aria-label="Scroll to bottom"
            className="pointer-events-auto absolute -top-2 grid size-8 -translate-y-full cursor-pointer place-items-center rounded-full border border-border/60 bg-background text-muted-foreground shadow-sm transition-colors hover:text-foreground"
          >
            <ArrowDown className="size-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Starter questions — only before any history; click sends immediately. */}
      {ready && messages.length === 0 && (
        <div className="flex shrink-0 justify-center px-4">
          <div className={cn("flex flex-wrap justify-center gap-2 pb-3", COLUMN)}>
            {SUGGESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                className="cursor-pointer rounded-full border border-border/60 bg-background px-3 py-1.5 text-[0.8rem] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input bar (~65%, centered), sitting low so its center lines up with the
          theme ball (bottom-8, ~44px from bottom). */}
      <div className="flex shrink-0 justify-center px-4 pb-5">
        <form
          onSubmit={onSubmit}
          className={cn(
            "flex items-center gap-2 rounded-2xl border border-border/60 bg-background px-3 py-2 shadow-sm",
            COLUMN,
          )}
        >
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={ready ? "Ask me anything…" : "Loading…"}
            disabled={!ready}
            // Form-filler / password-manager extensions mutate inputs before React
            // hydrates; suppress the resulting attribute-mismatch warning.
            suppressHydrationWarning
            className="flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
          />
          <ContextRing
            contextTokens={contextTokens}
            autoCompactTokens={autoCompactTokens}
            contextLimit={contextLimit}
            usage={usage}
            compacting={compacting}
            onCompact={compactNow}
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={busy || !text.trim()}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-40"
          >
            <ArrowUp className="size-4" strokeWidth={2.5} />
          </button>
        </form>
      </div>

      {memoryOpen && (
        <MemoryDialog
          memories={memory}
          onCancel={() => setMemoryOpen(false)}
          onSave={(ids) => {
            if (ids.length) removeMemories(ids);
            setMemoryOpen(false);
          }}
        />
      )}
      {clearOpen &&
        (messages.length === 0 ? (
          <ConfirmDialog
            title="Nothing to clear"
            message="There are no messages on this device yet, so there's nothing to delete. What the assistant remembers about you is managed separately — use the memory button for that."
            hideConfirm
            onCancel={() => setClearOpen(false)}
            onConfirm={() => setClearOpen(false)}
          />
        ) : (
          <ConfirmDialog
            title="Clear this conversation?"
            message="This permanently deletes the entire chat history on this device and can't be undone. What the assistant remembers about you is kept — use the memory button to manage that."
            confirmLabel="Clear history"
            onCancel={() => setClearOpen(false)}
            onConfirm={() => {
              clear();
              setClearOpen(false);
            }}
          />
        ))}
    </div>
  );
}
