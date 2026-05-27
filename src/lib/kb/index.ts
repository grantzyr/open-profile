import interestsData from "@/data/interests.json";
import metadata from "@/data/metadata.json";
import newsData from "@/data/news.json";
import profileData from "@/data/profile.json";
import publicationsData from "@/data/publications.json";

/**
 * Knowledge base — the facts the AMA bot answers from.
 *
 * The dataset is tiny and rarely changes, so it lives in src/data/*.json and is
 * bundled into the app at build time. Reads are in-process memory access (faster
 * than a network round-trip to Redis or a DB), and updating content is just an
 * edit + git push + redeploy. There is no search engine: the chat tools pull a
 * whole category and keyword-match it in JS via rankByKeywords().
 *
 * Redis is reserved for state that genuinely needs TTL/cross-request sharing —
 * session memory and rate limiting — not for the KB.
 */

export type ProfileFact = { key: string; value: string };
export type Publication = {
  id?: string; // stable id so news items can link to a paper (see NewsItem.pubIds)
  title: string;
  authors?: string;
  venue?: string;
  year?: number;
  url?: string;
  abstract?: string;
  tags?: string[];
};
export type NewsItem = {
  date: string;
  content: string;
  url?: string;
  pubIds?: string[]; // publications this news refers to (joined by get_news)
  details?: string; // extra context for the model (not shown in the News panel)
};
export type Interest = { category: string; content: string; tags?: string[] };

/**
 * Profile facts the bot can cite: socials/name derived from metadata.json (the
 * single source the page also uses) merged with the richer facts in profile.json.
 */
export function getProfile(): ProfileFact[] {
  const fromMetadata: ProfileFact[] = [
    { key: "name", value: metadata.name },
    metadata.hover_name && { key: "full_name", value: metadata.hover_name },
    metadata.description && { key: "role", value: metadata.description },
    metadata.socials?.email && {
      key: "email",
      value: metadata.socials.email.replace(/^mailto:/, ""),
    },
    metadata.socials?.scholar && {
      key: "google_scholar",
      value: metadata.socials.scholar,
    },
    metadata.socials?.github && { key: "github", value: metadata.socials.github },
  ].filter(Boolean) as ProfileFact[];

  // profile.json wins on key collisions (lets you override a derived fact).
  const extra = profileData as ProfileFact[];
  const map = new Map<string, string>();
  for (const f of fromMetadata) map.set(f.key, f.value);
  for (const f of extra) map.set(f.key, f.value);
  return [...map].map(([key, value]) => ({ key, value }));
}

export function getPublications(): Publication[] {
  return publicationsData as Publication[];
}

export function getPublicationById(id: string): Publication | undefined {
  return getPublications().find((p) => p.id === id);
}

// ── Compact publication records ─────────────────────────────────────────────
// List/search results omit the abstract and the full author list to keep tool
// output small; instead they carry the owner's author *position* as a short
// phrase. The full record (authors + abstract) is fetched on demand by id.

/** Owner's name as it appears in author lists (e.g. "Jane Doe"). */
const OWNER_NAME = metadata.hover_name || metadata.name;

/** Split an author string ("A, B, C and D") into individual names. */
function splitAuthors(authors?: string): string[] {
  if (!authors) return [];
  return authors
    .split(/\s*,\s*|\s+and\s+/i)
    .map((a) => a.trim())
    .filter(Boolean);
}

/**
 * Where the owner sits in a paper's author list, as a short phrase the model can
 * cite — e.g. "Jane Doe is author 1 of 6 (co-first)". Returns undefined if the
 * owner isn't found. Lets us give author *position* without shipping the whole list.
 */
export function ownerAuthorship(authors?: string): string | undefined {
  const list = splitAuthors(authors);
  const idx = list.findIndex((a) =>
    a.toLowerCase().includes(OWNER_NAME.toLowerCase()),
  );
  if (idx < 0) return undefined;
  const coFirst = /\*|\(co-first\)/i.test(list[idx]);
  return `${OWNER_NAME} is author ${idx + 1} of ${list.length}${coFirst ? " (co-first)" : ""}`;
}

export type CompactPublication = {
  id?: string;
  title: string;
  venue?: string;
  year?: number;
  url?: string;
  tags?: string[];
  ownerAuthorship?: string;
};

/** Strip a publication down to the fields used in list/search results. */
export function toCompactPublication(p: Publication): CompactPublication {
  return {
    id: p.id,
    title: p.title,
    venue: p.venue,
    year: p.year,
    url: p.url,
    tags: p.tags,
    ownerAuthorship: ownerAuthorship(p.authors),
  };
}

/** News, newest first (src/data/news.json is authored in that order). */
export function getNews(): NewsItem[] {
  return newsData as NewsItem[];
}

export function getInterests(): Interest[] {
  return interestsData as Interest[];
}

// ── In-memory keyword search ────────────────────────────────────────────────

const STOPWORDS = new Set([
  "the", "a", "an", "of", "to", "in", "on", "for", "and", "or", "is", "are",
  "what", "who", "your", "you", "do", "does", "did", "about", "me", "tell",
  "i", "my", "with", "have", "has",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * Rank items by overlap between the query tokens and each item's searchable
 * text. Returns the top `limit` items scoring above zero; an empty/whitespace
 * query returns the first `limit` items unchanged (preserves source ordering).
 */
export function rankByKeywords<T>(
  items: T[],
  query: string | undefined,
  toText: (item: T) => string,
  limit = 5,
): T[] {
  const q = (query ?? "").trim();
  if (!q) return items.slice(0, limit);

  const queryTokens = tokenize(q);
  if (queryTokens.length === 0) return items.slice(0, limit);

  const scored = items.map((item) => {
    const haystack = toText(item).toLowerCase();
    const itemTokens = new Set(tokenize(haystack));
    let score = 0;
    for (const qt of queryTokens) {
      if (itemTokens.has(qt)) score += 2; // whole-word hit
      else if (haystack.includes(qt)) score += 1; // substring hit
    }
    return { item, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.item);
}
