"use client";

import * as React from "react";

import { ScrambleText } from "@/components/scramble-text";
import { useSidebar } from "@/components/sidebar";

type NameButtonProps = Omit<
  React.ComponentProps<typeof ScrambleText>,
  "onClick"
>;

/**
 * The user's name, rendered as a scrambling, clickable control that toggles the
 * Chat panel in the shared sidebar (instead of navigating). Used for both the
 * header logo and the inline name in the intro copy.
 */
export function NameButton(props: NameButtonProps) {
  const { toggleChat } = useSidebar();
  return (
    <ScrambleText
      {...props}
      role="button"
      tabIndex={0}
      onClick={toggleChat}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleChat();
        }
      }}
    />
  );
}
