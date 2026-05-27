"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Pencil } from "lucide-react";

const COLLAPSED = 52; // px ≈ 2.6 lines of text-sm; matches the fade region.

/**
 * Visitor message bubble. Collapsed it's height-clamped to ~2 lines with a fade
 * (no "…" truncation); a hover-only button toggles more/less. A hover pencil
 * starts inline editing — saving re-sends from that point (via onEdit).
 */
export function UserBubble({
  text,
  onEdit,
}: {
  text: string;
  onEdit?: (text: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const animateRef = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setOverflowing(el.scrollHeight > COLLAPSED + 1);
  }, [text]);

  const save = () => {
    const t = draft.trim();
    setEditing(false);
    if (t && t !== text) onEdit?.(t);
  };
  const cancel = () => {
    setDraft(text);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="w-full max-w-[92%]">
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              cancel();
            }
          }}
          rows={Math.min(6, draft.split("\n").length + 1)}
          className="w-full resize-none rounded-2xl border border-border/60 bg-muted px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
        />
        <div className="mt-1 flex justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={cancel}
            className="rounded-md px-2 py-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            className="rounded-md bg-foreground px-2 py-1 font-medium text-background transition-opacity hover:opacity-90"
          >
            Send
          </button>
        </div>
      </div>
    );
  }

  const transition = animateRef.current
    ? ({ type: "spring", bounce: 0, duration: 0.4 } as const)
    : ({ duration: 0 } as const);

  return (
    <div className="group relative max-w-[80%]">
      {onEdit && (
        <button
          type="button"
          onClick={() => {
            setDraft(text);
            setEditing(true);
          }}
          aria-label="Edit message"
          className="absolute top-1/2 right-full mr-1.5 -translate-y-1/2 rounded-md p-1 text-foreground/50 opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
        >
          <Pencil className="size-3.5" strokeWidth={1.75} />
        </button>
      )}

      <div className="rounded-2xl bg-foreground px-3 py-2 text-sm text-background">
        <motion.div
          initial={false}
          animate={{ height: overflowing && !expanded ? COLLAPSED : "auto" }}
          transition={transition}
          className="relative overflow-hidden"
        >
          <div ref={ref} className="whitespace-pre-wrap">
            {text}
          </div>
          {overflowing && (
            <motion.div
              aria-hidden
              initial={false}
              animate={{ opacity: expanded ? 0 : 1 }}
              transition={transition}
              className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-foreground to-transparent"
            />
          )}
        </motion.div>
      </div>

      {overflowing && (
        <button
          type="button"
          onClick={() => {
            animateRef.current = true;
            setExpanded((e) => !e);
          }}
          className="absolute right-3 bottom-1 rounded-md bg-background px-1.5 py-0.5 text-[0.7rem] font-medium text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
