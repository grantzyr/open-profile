"use client";

import { motion } from "motion/react";

import { cn } from "@/lib/utils";

/** Placeholder shown while persisted history loads, so the panel doesn't flash
 *  empty → full (and then scroll) when reopening a chat with messages. */
const BARS = [
  { w: "58%", side: "self-start" },
  { w: "72%", side: "self-end" },
  { w: "46%", side: "self-start" },
  { w: "66%", side: "self-end" },
];

export function ChatSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-3 py-2">
      {BARS.map((b, i) => (
        <motion.div
          key={i}
          className={cn("h-9 rounded-2xl bg-muted", b.side)}
          style={{ width: b.w }}
          animate={{ opacity: [0.45, 0.85, 0.45] }}
          transition={{
            duration: 1.3,
            repeat: Infinity,
            delay: i * 0.12,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}
