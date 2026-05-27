"use client";

import * as React from "react";
import { useEffect, useRef } from "react";

import { scrambleText } from "@/lib/scramble";

/**
 * Wraps content so that hovering (or tapping) anywhere within it scrambles
 * every descendant [data-scramble] element at once — mirrors the original
 * site's ".intro" group behavior.
 */
export function ScrambleGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const isTouch = () => window.matchMedia("(hover: none)").matches;
    let toggled = false;

    const scrambleAll = (toHover: boolean, duration: number) => {
      root.querySelectorAll<HTMLElement>("[data-scramble]").forEach((el) => {
        const name = el.dataset.name ?? el.textContent ?? "";
        const target = toHover ? (el.dataset.hover ?? name) : name;
        scrambleText(el, target, duration);
      });
    };

    const onEnter = () => {
      if (!isTouch()) scrambleAll(true, 400);
    };
    const onLeave = () => {
      if (!isTouch()) scrambleAll(false, 350);
    };
    const onClick = () => {
      if (!isTouch()) return;
      toggled = !toggled;
      scrambleAll(toggled, 400);
    };

    root.addEventListener("mouseenter", onEnter);
    root.addEventListener("mouseleave", onLeave);
    root.addEventListener("click", onClick);
    return () => {
      root.removeEventListener("mouseenter", onEnter);
      root.removeEventListener("mouseleave", onLeave);
      root.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <div ref={ref} data-scramble-group className={className}>
      {children}
    </div>
  );
}
