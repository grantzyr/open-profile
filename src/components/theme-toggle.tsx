"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // True between drag start and the click that follows it, so a drag doesn't
  // also fire the click handler (avoids a double toggle).
  const draggedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
    return () => document.documentElement.classList.remove("dragging-toggle");
  }, []);

  const toggle = () => {
    if (!mounted) return;
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  // Render only after mount: motion's `drag` injects client-only inline styles
  // (touch-action, user-select…) that aren't in the SSR HTML, which would trip a
  // hydration mismatch. Mounting client-side avoids the SSR/client diff.
  if (!mounted) return null;

  return (
    <motion.button
      aria-label="Toggle theme"
      drag
      dragSnapToOrigin
      // No constraints/elastic => the ball tracks the pointer 1:1. On release it
      // springs back to origin; low damping => wobble, and a farther drag means
      // a larger snap-back, so it wobbles more the farther it was taken.
      dragTransition={{ bounceStiffness: 320, bounceDamping: 8 }}
      whileDrag={{ scale: 1.2 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: "spring", stiffness: 300, damping: 12 }}
      onDragStart={() => {
        draggedRef.current = true;
        // Keep the system grabbing cursor and disable every other element's
        // pointer events for the duration of the drag (see globals.css), so the
        // pointer can't hover/scramble things while dragging the ball.
        document.documentElement.classList.add("dragging-toggle");
      }}
      onDragEnd={() => {
        document.documentElement.classList.remove("dragging-toggle");
        toggle();
        // Reset after the synthetic click (which fires right after pointerup)
        // has had its chance to be suppressed.
        setTimeout(() => {
          draggedRef.current = false;
        }, 0);
      }}
      onClick={() => {
        if (draggedRef.current) return;
        toggle();
      }}
      className="fixed right-8 bottom-8 z-10 h-6 w-6 cursor-grab rounded-full bg-theme-toggle shadow-[0_0_14px_2px] shadow-theme-toggle/45 transition-shadow duration-300 hover:shadow-[0_0_18px_3px] hover:shadow-theme-toggle/60"
    />
  );
}
