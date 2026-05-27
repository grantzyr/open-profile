import { frame, cancelFrame, type FrameData } from "motion";

export const letters =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%^&*";

// Track the in-flight frame callback per element so a new scramble cancels the
// previous one (e.g. rapid hover in/out).
const active = new WeakMap<HTMLElement, (data: FrameData) => void>();

/**
 * Animate `element`'s text from its current value to `targetText`, locking
 * characters left-to-right while scrambling the rest.
 *
 * Driven by Motion's unified frame loop (`frame`/`cancelFrame`): every running
 * animation shares a single rAF with batched DOM writes — no React re-renders,
 * no per-animation timers, runs at the display's refresh rate (e.g. 120fps).
 */
export function scrambleText(
  element: HTMLElement,
  targetText: string,
  duration: number = 400,
) {
  const existing = active.get(element);
  if (existing) {
    cancelFrame(existing);
    active.delete(element);
  }

  // Respect users who prefer reduced motion: jump straight to the target.
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    element.textContent = targetText;
    return;
  }

  const startText = element.textContent || "";
  const targetLength = targetText.length;
  let start: number | null = null;

  const update = ({ timestamp }: FrameData) => {
    if (start === null) start = timestamp;
    const progress = Math.min((timestamp - start) / duration, 1);

    const currentLength = Math.round(
      startText.length + (targetLength - startText.length) * progress,
    );
    const lockCount = Math.floor(progress * targetLength);

    let currentString = "";
    for (let i = 0; i < currentLength; i++) {
      currentString +=
        i < lockCount
          ? targetText[i]
          : letters[Math.floor(Math.random() * letters.length)];
    }
    element.textContent = currentString;

    if (progress >= 1) {
      element.textContent = targetText;
      cancelFrame(update);
      active.delete(element);
    }
  };

  active.set(element, update);
  // keepAlive = true → re-run every frame until cancelled.
  frame.update(update, true);
}
