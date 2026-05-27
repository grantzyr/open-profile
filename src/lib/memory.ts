import { redis } from "@/lib/redis";

/**
 * Per-session bot memory. The bot can add facts about the current visitor (via
 * `remember`), update them (`update_memory`), or delete them (`delete_memory`) —
 * each fact carries a stable id so the model and the visitor's "Forget me" dialog
 * can target a specific entry. Keyed by the client session id, isolated per
 * visitor, expired after 48h (sliding). Nothing here identifies a real person.
 *
 * Storage is a Redis list of `{id, fact}` objects, newest first. @upstash/redis
 * serializes/deserializes JSON itself, so we store the objects directly (no manual
 * JSON.stringify — that would double-encode). Legacy plain-string entries (pre-id)
 * are wrapped on read, so old sessions keep working.
 */

export type MemoryItem = { id: string; fact: string };

const TTL_SECONDS = 48 * 60 * 60; // 48h
const MAX_FACTS = 50;
const key = (sessionId: string) => `mem:${sessionId}`;
const newId = () => crypto.randomUUID().slice(0, 8);

/** Normalize a stored entry (object from new writes, or legacy plain string). */
function parseItem(raw: unknown): MemoryItem {
  if (raw && typeof raw === "object") {
    const o = raw as Partial<MemoryItem>;
    if (typeof o.id === "string" && typeof o.fact === "string") {
      return { id: o.id, fact: o.fact };
    }
  }
  return { id: newId(), fact: typeof raw === "string" ? raw : String(raw) };
}

async function readItems(sessionId: string): Promise<MemoryItem[]> {
  const raw = (await redis.lrange(key(sessionId), 0, -1)) as unknown[];
  return raw.map(parseItem);
}

/** Replace the list with exactly `items` (kept newest-first), refreshing TTL. */
async function writeItems(sessionId: string, items: MemoryItem[]): Promise<void> {
  const k = key(sessionId);
  await redis.del(k);
  if (items.length) {
    await redis.rpush(k, ...items); // objects; Upstash serializes them
    await redis.expire(k, TTL_SECONDS);
  }
}

/** Read remembered facts (newest first) and refresh the TTL for active sessions. */
export async function getMemory(sessionId: string): Promise<MemoryItem[]> {
  if (!sessionId) return [];
  const items = await readItems(sessionId);
  if (items.length) await redis.expire(key(sessionId), TTL_SECONDS);
  return items;
}

/** How many facts are remembered for a session. */
export async function countMemory(sessionId: string): Promise<number> {
  if (!sessionId) return 0;
  return redis.llen(key(sessionId));
}

/** Add a new fact; returns the created item (with its id) or null if empty. */
export async function addMemory(
  sessionId: string,
  fact: string,
): Promise<MemoryItem | null> {
  const trimmed = fact?.trim();
  if (!sessionId || !trimmed) return null;
  const k = key(sessionId);
  const item: MemoryItem = { id: newId(), fact: trimmed };
  await redis.lpush(k, item); // object; Upstash serializes it
  await redis.ltrim(k, 0, MAX_FACTS - 1);
  await redis.expire(k, TTL_SECONDS);
  return item;
}

/** Replace the text of an existing fact by id. Returns false if id not found. */
export async function updateMemory(
  sessionId: string,
  id: string,
  fact: string,
): Promise<boolean> {
  const trimmed = fact?.trim();
  if (!sessionId || !id || !trimmed) return false;
  const items = await readItems(sessionId);
  const idx = items.findIndex((i) => i.id === id);
  if (idx < 0) return false;
  items[idx] = { id, fact: trimmed };
  await writeItems(sessionId, items);
  return true;
}

/** Delete facts by id (model tool & visitor's "Forget me" dialog). Returns kept. */
export async function deleteMemory(
  sessionId: string,
  ids: string[],
): Promise<MemoryItem[]> {
  if (!sessionId) return [];
  const drop = new Set(ids);
  const kept = (await readItems(sessionId)).filter((i) => !drop.has(i.id));
  await writeItems(sessionId, kept);
  return kept;
}

export async function clearMemory(sessionId: string): Promise<void> {
  if (!sessionId) return;
  await redis.del(key(sessionId));
}
