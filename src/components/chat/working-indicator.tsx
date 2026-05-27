"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";

import { scrambleText } from "@/lib/scramble";

/**
 * The single "agent is working" line shown at the bottom of a streaming turn
 * (Claude Code style): a looping 4-dots ↔ ✕ morph plus a word that scrambles
 * through random gerunds, until the final response finishes. Completed steps land
 * in the timeline as static nodes; this is the only live "in progress" affordance.
 */
const WORDS = [
  "Thinking",
  "Reasoning",
  "Researching",
  "Digging",
  "Crafting",
  "Mulling",
  "Gathering",
  "Considering",
  "Working",
  "Cooking",
];

// Four lines, each anchored at a corner; the free end animates corner → center,
// so they read as 4 dots when retracted and an ✕ when extended. The whole glyph
// also rotates clockwise; rotation (3s) and morph (1.5s) are phase-locked 2:1, so
// every 90° of turn it swaps between a clean square of dots and a true ✕.
const CORNERS = [
  { x: 3.5, y: 3.5 },
  { x: 12.5, y: 3.5 },
  { x: 3.5, y: 12.5 },
  { x: 12.5, y: 12.5 },
];
const CENTER = 8;

function DotsMorph() {
  return (
    <motion.div
      className="size-4 shrink-0 text-muted-foreground"
      animate={{ rotate: 360 }}
      transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
    >
      <svg
        viewBox="0 0 16 16"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.7}
        strokeLinecap="round"
      >
        {CORNERS.map((c, i) => (
          <motion.line
            key={i}
            x1={c.x}
            y1={c.y}
            initial={{ x2: c.x, y2: c.y }}
            animate={{ x2: [c.x, CENTER, c.x], y2: [c.y, CENTER, c.y] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
      </svg>
    </motion.div>
  );
}

export function WorkingIndicator() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let i = Math.floor(Math.random() * WORDS.length);
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const el = ref.current;
      if (!el) return;
      scrambleText(el, `${WORDS[i]}…`, 500);
      i = (i + 1 + Math.floor(Math.random() * (WORDS.length - 1))) % WORDS.length;
      timer = setTimeout(tick, 1600);
    };

    tick();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex items-center gap-2 self-start text-muted-foreground">
      <DotsMorph />
      <span ref={ref} className="text-sm" />
    </div>
  );
}
