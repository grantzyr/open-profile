import type { UIMessage } from "ai";

/**
 * Client-side chat session + history persistence.
 *
 * - One session id per browser, stored in localStorage, so multiple tabs of the
 *   same browser share the same conversation (and never mix with other users).
 * - History is stored client-side only, keyed by session id, and expires 48h
 *   after the last activity — matching the server-side memory TTL. Nothing is
 *   persisted on the server.
 */

const SESSION_KEY = "ama:sessionId";
const TTL_MS = 48 * 60 * 60 * 1000; // 48h
const historyKey = (sid: string) => `ama:history:${sid}`;

type StoredHistory = { messages: UIMessage[]; updatedAt: number };

/**
 * UUID v4 that works outside a secure context. `crypto.randomUUID` only exists
 * over HTTPS/localhost, but this site is also viewed over http://<ip>:3000, where
 * it's undefined — so fall back to `crypto.getRandomValues` (available on http),
 * then Math.random as a last resort.
 */
function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

/** Get the browser's session id, creating one on first use. */
export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  let sid = localStorage.getItem(SESSION_KEY);
  if (!sid) {
    sid = uuid();
    localStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

/** Mint a fresh session id (used by "clear conversation"). */
export function resetSession(): string {
  const sid = uuid();
  if (typeof window !== "undefined") localStorage.setItem(SESSION_KEY, sid);
  return sid;
}

/** Load persisted messages, discarding them if older than the 48h TTL. */
export function loadHistory(sid: string): UIMessage[] {
  if (typeof window === "undefined" || !sid) return [];
  try {
    const raw = localStorage.getItem(historyKey(sid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredHistory;
    if (!parsed?.updatedAt || Date.now() - parsed.updatedAt > TTL_MS) {
      localStorage.removeItem(historyKey(sid));
      return [];
    }
    return parsed.messages ?? [];
  } catch {
    return [];
  }
}

/** Persist messages (refreshes the 48h window). Empty history clears the key. */
export function saveHistory(sid: string, messages: UIMessage[]): void {
  if (typeof window === "undefined" || !sid) return;
  if (messages.length === 0) {
    localStorage.removeItem(historyKey(sid));
    return;
  }
  const payload: StoredHistory = { messages, updatedAt: Date.now() };
  localStorage.setItem(historyKey(sid), JSON.stringify(payload));
}

export function clearHistory(sid: string): void {
  if (typeof window === "undefined" || !sid) return;
  localStorage.removeItem(historyKey(sid));
}
