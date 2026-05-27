"use client";

import { cn } from "@/lib/utils";
import type { DailyUsage } from "@/lib/chat/use-ama-chat";

/**
 * Context-usage ring shown left of Send. The arc fills toward the auto-compact
 * point; hover shows details (remaining context %, daily request budget), and
 * clicking compacts the conversation now.
 */
export function ContextRing({
  contextTokens,
  autoCompactTokens,
  contextLimit,
  usage,
  compacting,
  onCompact,
}: {
  contextTokens: number;
  autoCompactTokens: number;
  contextLimit: number;
  usage: DailyUsage | null;
  compacting: boolean;
  onCompact: () => void;
}) {
  const fill = Math.min(1, Math.max(0, contextTokens / autoCompactTokens));
  const remainingPct = Math.max(0, Math.round((1 - fill) * 100));
  const r = 7;
  const circ = 2 * Math.PI * r;
  const arcColor =
    fill > 0.9 ? "text-red-500" : fill > 0.7 ? "text-amber-500" : "text-foreground/70";
  const resetH = usage
    ? Math.max(1, Math.ceil((usage.reset - Date.now()) / 3_600_000))
    : null;

  return (
    <div className="group relative shrink-0">
      <button
        type="button"
        onClick={onCompact}
        disabled={compacting}
        aria-label="Context usage — click to compact"
        className="grid size-8 cursor-pointer place-items-center rounded-full transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-50"
      >
        <svg viewBox="0 0 18 18" className="size-8 -rotate-90">
          <circle
            cx="9"
            cy="9"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-muted-foreground/25"
          />
          <circle
            cx="9"
            cy="9"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className={cn("transition-all", arcColor)}
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - fill)}
          />
        </svg>
      </button>

      <div className="pointer-events-none absolute right-0 bottom-full z-30 mb-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border/60 bg-background p-3 text-xs opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
        <p className="font-medium text-foreground">
          {remainingPct}% of context remaining until auto-compact.
        </p>
        <p className="mt-0.5 text-muted-foreground">
          {compacting ? "Compacting…" : "Click the ring to compact now."}
        </p>
        <div className="my-2 h-px bg-border/60" />
        <p className="text-muted-foreground">
          ≈{contextTokens.toLocaleString()} / {contextLimit.toLocaleString()} tokens
        </p>
        {usage && (
          <p className="mt-0.5 text-muted-foreground">
            {usage.remaining}/{usage.limit} requests left today
            {resetH ? ` · resets in ${resetH}h` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
