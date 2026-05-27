"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Stick-to-bottom scrolling (adapted from Vercel's ai-chatbot). A MutationObserver
 * + ResizeObserver watch the container, so we re-pin AFTER the DOM actually changes
 * (incl. markdown reflow) — that's what keeps streaming smooth instead of jittery.
 * Auto-scroll only when already at the bottom and the user isn't actively scrolling.
 */
export function useScrollToBottom() {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true);
  const isUserScrollingRef = useRef(false);

  const checkIfAtBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    const { scrollTop, scrollHeight, clientHeight } = el;
    return scrollTop + clientHeight >= scrollHeight - 100;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = containerRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  // Track at-bottom + whether the user is actively scrolling (passive listener).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      isUserScrollingRef.current = true;
      clearTimeout(t);
      const atBottom = checkIfAtBottom();
      setIsAtBottom(atBottom);
      isAtBottomRef.current = atBottom;
      t = setTimeout(() => {
        isUserScrollingRef.current = false;
      }, 150);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      clearTimeout(t);
    };
  }, [checkIfAtBottom]);

  // Re-pin to the bottom when content/size changes, if appropriate.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const scrollIfNeeded = () => {
      if (isAtBottomRef.current && !isUserScrollingRef.current) {
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
        });
      }
    };
    const mo = new MutationObserver(scrollIfNeeded);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = new ResizeObserver(scrollIfNeeded);
    ro.observe(el);
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, []);

  return { containerRef, endRef, isAtBottom, scrollToBottom };
}
