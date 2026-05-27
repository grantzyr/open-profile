"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CornerDownLeft, RotateCcw, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Instant hover tooltip styled like the ContextRing panel (no native-title delay).
 * Anchored below its trigger since these live in the chat's top bar.
 */
export function IconTip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group/tip relative flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full right-0 z-40 mt-1.5 w-max max-w-[220px] rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-xs text-muted-foreground opacity-0 shadow-lg transition-opacity duration-100 group-hover/tip:opacity-100"
      >
        {label}
      </span>
    </div>
  );
}

/** Centered modal scaffold: dim backdrop (click = cancel) + a small spring panel. */
function DialogShell({
  onCancel,
  children,
}: {
  onCancel: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-[min(26rem,100%)] rounded-2xl border border-border/60 bg-background p-4 shadow-xl"
      >
        {children}
      </motion.div>
    </div>
  );
}

function Footer({
  onCancel,
  onConfirm,
  confirmLabel,
  danger,
  confirmDisabled,
  hideConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  danger?: boolean;
  confirmDisabled?: boolean;
  hideConfirm?: boolean; // for empty-state dialogs where there's nothing to act on
}) {
  return (
    <div className="mt-4 flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 px-3 py-1.5 text-[0.8rem] text-muted-foreground transition-colors hover:text-foreground"
      >
        Cancel
        <kbd className="rounded border border-border bg-muted/50 px-1.5 py-px font-sans text-[0.6rem] tracking-wide text-muted-foreground">
          ESC
        </kbd>
      </button>
      {!hideConfirm && (
        <button
          type="button"
          onClick={onConfirm}
          disabled={confirmDisabled}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8rem] font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-40",
            danger ? "bg-red-500" : "bg-foreground",
          )}
        >
          {confirmLabel}
          <kbd className="grid place-items-center rounded border border-background/25 bg-background/15 px-1 py-px">
            <CornerDownLeft className="size-3" strokeWidth={2.25} />
          </kbd>
        </button>
      )}
    </div>
  );
}

/**
 * Confirm dialog (clear history). Enter = confirm, Esc = cancel. Pass `hideConfirm`
 * for an empty-state variant where there's nothing to do — only Cancel is shown,
 * and Enter just closes (no destructive action).
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  hideConfirm,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  hideConfirm?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    // Capture phase + stopImmediatePropagation so Esc/Enter act ONLY on this
    // dialog and don't reach the chat's own Esc-to-close handler underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCancel();
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (hideConfirm) onCancel();
        else onConfirm();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onConfirm, onCancel, hideConfirm]);

  return (
    <DialogShell onCancel={onCancel}>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted-foreground">
        {message}
      </p>
      <Footer
        onCancel={onCancel}
        onConfirm={onConfirm}
        confirmLabel={confirmLabel}
        hideConfirm={hideConfirm}
        danger={!hideConfirm}
      />
    </DialogShell>
  );
}

/**
 * Memory manager: lists what the bot remembers and lets the visitor mark entries
 * to forget (toggle per row — no adding). Marking only greys a row out; nothing is
 * deleted until save. Enter = save the deletions, Esc = cancel (discard marks).
 */
export function MemoryDialog({
  memories,
  onSave,
  onCancel,
}: {
  memories: { id: string; fact: string }[];
  onSave: (removeIds: string[]) => void;
  onCancel: () => void;
}) {
  const [marked, setMarked] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setMarked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  useEffect(() => {
    // Capture phase + stopImmediatePropagation so Esc/Enter act ONLY on this
    // dialog and don't reach the chat's own Esc-to-close handler underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCancel();
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onSave([...marked]);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [marked, onSave, onCancel]);

  return (
    <DialogShell onCancel={onCancel}>
      <h2 className="text-sm font-semibold text-foreground">
        What the assistant remembers about you
      </h2>
      <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted-foreground">
        Mark any entry to forget it. This only lives in your session and expires
        after 48h. You can&apos;t add entries here.
      </p>

      {memories.length === 0 ? (
        <div className="mt-3 rounded-lg border border-border/60 px-3 py-4 text-center text-[0.8rem] text-muted-foreground">
          <p>Nothing remembered yet.</p>
          <p className="mt-1.5">
            Try telling the assistant your name to add one.
          </p>
        </div>
      ) : (
        <ul className="mt-3 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
          {memories.map((m) => {
            const isMarked = marked.has(m.id);
            return (
              <li
                key={m.id}
                className={cn(
                  "flex items-start gap-2 rounded-lg border border-border/60 px-2.5 py-2 text-[0.8rem] transition-colors",
                  isMarked && "border-red-500/30 bg-red-500/5",
                )}
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 break-words text-foreground",
                    isMarked && "text-muted-foreground line-through",
                  )}
                >
                  {m.fact}
                </span>
                <button
                  type="button"
                  onClick={() => toggle(m.id)}
                  aria-label={isMarked ? "Keep this memory" : "Forget this memory"}
                  className={cn(
                    "mt-px shrink-0 cursor-pointer rounded-md p-0.5 transition-colors",
                    isMarked
                      ? "text-muted-foreground hover:text-foreground"
                      : "text-foreground/40 hover:text-red-500",
                  )}
                >
                  {isMarked ? (
                    <RotateCcw className="size-4" strokeWidth={1.75} />
                  ) : (
                    <Trash2 className="size-4" strokeWidth={1.75} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Footer
        onCancel={onCancel}
        onConfirm={() => onSave([...marked])}
        confirmLabel={marked.size ? `Forget ${marked.size}` : "Save"}
        confirmDisabled={marked.size === 0}
        danger={marked.size > 0}
      />
    </DialogShell>
  );
}
