"use client";

import * as React from "react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";
import { scrambleText } from "@/lib/scramble";

type ScrambleTextProps = {
  text: string;
  hoverText?: string;
  as?: React.ElementType;
  className?: string;
  // Superset of anchor + global attributes so the polymorphic `as` can be a
  // span (default) or an <a> with href/target/rel, etc.
} & Omit<React.ComponentPropsWithoutRef<"a">, "children">;

/**
 * Renders text that scrambles to `hoverText` on hover (or tap, on touch
 * devices). When nested inside a [data-scramble-group], the group drives the
 * animation instead, so individual listeners are skipped.
 */
export function ScrambleText({
  text,
  hoverText,
  as: Tag = "span",
  className,
  ...props
}: ScrambleTextProps) {
  const ref = useRef<HTMLElement>(null);
  const hover = hoverText ?? text;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Coordinated groups handle their descendants centrally.
    if (el.closest("[data-scramble-group]")) return;

    const isTouch = () => window.matchMedia("(hover: none)").matches;
    let toggled = false;

    const onEnter = () => {
      if (!isTouch()) scrambleText(el, hover, 400);
    };
    const onLeave = () => {
      if (!isTouch()) scrambleText(el, text, 350);
    };
    const onClick = () => {
      if (!isTouch()) return;
      toggled = !toggled;
      scrambleText(el, toggled ? hover : text, 400);
    };

    el.addEventListener("mouseenter", onEnter);
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("click", onClick);
    return () => {
      el.removeEventListener("mouseenter", onEnter);
      el.removeEventListener("mouseleave", onLeave);
      el.removeEventListener("click", onClick);
    };
  }, [text, hover]);

  return (
    <Tag
      ref={ref}
      className={cn("scramble-text", className)}
      data-scramble=""
      data-name={text}
      data-hover={hover}
      {...props}
    >
      {text}
    </Tag>
  );
}
