import { tool } from "ai";
import { z } from "zod";

import {
  getInterests,
  getNews,
  getProfile,
  getPublicationById,
  getPublications,
  rankByKeywords,
  toCompactPublication,
} from "@/lib/kb";
import { addMemory, deleteMemory, updateMemory } from "@/lib/memory";

/**
 * Read-only tools the AMA bot uses to ground its answers in the knowledge base.
 * Each pulls a whole (tiny) category from the bundled JSON and keyword-filters it
 * in JS. They never write anything.
 */
export const kbTools = {
  get_profile: tool({
    description:
      "Get facts about the site owner: name, role, bio, location, education, current work, and contact / social links (email, GitHub, Google Scholar). Use this for any question about who they are or how to reach them.",
    inputSchema: z.object({
      query: z
        .string()
        .optional()
        .describe(
          "Optional keyword to narrow the facts, e.g. 'education' or 'contact'. Omit to get everything.",
        ),
    }),
    execute: async ({ query }) => {
      const facts = getProfile();
      const matched = rankByKeywords(facts, query, (f) => `${f.key} ${f.value}`, 12);
      // Profile is tiny — if a query matched nothing, return all facts anyway.
      return { facts: matched.length ? matched : facts };
    },
  }),

  search_publications: tool({
    description:
      "Search the owner's academic publications (papers). Filter by free-text query, year, and/or tag. Use for questions about their research, papers, or where/when something was published. By default results are compact (title, venue, year, tags, url, and the owner's author position). Set includeAuthors and/or includeAbstract to also get the full author list / abstract for all matches at once; for one specific paper, get_publication is the lighter option.",
    inputSchema: z.object({
      query: z
        .string()
        .optional()
        .describe("Keywords to match against title, abstract, venue, authors, tags."),
      year: z.number().int().optional().describe("Restrict to a publication year."),
      tag: z.string().optional().describe("Restrict to a topic tag, e.g. 'llm'."),
      limit: z.number().int().min(1).max(20).optional().default(5),
      includeAuthors: z
        .boolean()
        .optional()
        .default(false)
        .describe(
          "Include each paper's full author list (otherwise only the owner's author position is returned).",
        ),
      includeAbstract: z
        .boolean()
        .optional()
        .default(false)
        .describe(
          "Include each paper's abstract (costs more tokens). For just one paper, prefer get_publication.",
        ),
    }),
    execute: async ({ query, year, tag, limit, includeAuthors, includeAbstract }) => {
      let items = getPublications();
      if (year != null) items = items.filter((p) => p.year === year);
      if (tag) {
        const t = tag.toLowerCase();
        items = items.filter((p) => (p.tags ?? []).some((x) => x.toLowerCase() === t));
      }
      // Rank over the full text (incl. abstract + authors) for good matching, then
      // shape the output: compact by default, with authors/abstract added on request.
      const results = rankByKeywords(
        items,
        query,
        (p) =>
          `${p.title} ${p.abstract ?? ""} ${p.venue ?? ""} ${p.authors ?? ""} ${(p.tags ?? []).join(" ")}`,
        limit,
      );
      const publications = results.map((p) => ({
        ...toCompactPublication(p),
        ...(includeAuthors ? { authors: p.authors } : {}),
        ...(includeAbstract ? { abstract: p.abstract } : {}),
      }));
      return { count: results.length, publications };
    },
  }),

  get_publication: tool({
    description:
      "Get the complete record for a single publication by its id (full author list + abstract). Use after search_publications or get_news when the visitor wants details about a specific paper.",
    inputSchema: z.object({
      id: z
        .string()
        .describe(
          "The publication id from a prior search_publications / get_news result, e.g. 'emnlp2025-turnbench'.",
        ),
    }),
    execute: async ({ id }) => {
      const publication = getPublicationById(id);
      return publication ? { found: true, publication } : { found: false, id };
    },
  }),

  get_news: tool({
    description:
      "Get the owner's recent news / updates (talks, paper acceptances, milestones), newest first. Optionally filter by keyword. By default it also joins in the full metadata of any publications a news item refers to, so you can answer follow-ups (authors, venue, year) without a second call.",
    inputSchema: z.object({
      query: z.string().optional().describe("Optional keyword to filter the news."),
      limit: z.number().int().min(1).max(20).optional().default(5),
      join: z
        .boolean()
        .optional()
        .default(true)
        .describe(
          "When true (default), also return the full metadata of publications linked from the matched news items (via their pubIds), so news → paper can be chained in one call.",
        ),
    }),
    execute: async ({ query, limit, join }) => {
      const results = rankByKeywords(
        getNews(),
        query,
        (n) => `${n.date} ${n.content} ${n.details ?? ""}`,
        limit,
      );

      if (!join) return { count: results.length, news: results };

      // Join: pull every publication the matched news refers to (deduped, source
      // order preserved) so the model gets news + paper at once. Compact shape —
      // call get_publication for a paper's full author list / abstract.
      const wanted = new Set(results.flatMap((n) => n.pubIds ?? []));
      const linkedPublications = wanted.size
        ? getPublications()
            .filter((p) => p.id && wanted.has(p.id))
            .map(toCompactPublication)
        : [];

      return { count: results.length, news: results, linkedPublications };
    },
  }),

  // Human-in-the-loop: no `execute`, so the SDK pauses and the visitor answers in
  // the UI (option buttons or a free-text "Other"); the answer is fed back and the
  // model continues.
  ask_user_question: tool({
    description:
      "Ask the visitor a multiple-choice question when you need them to choose between options to proceed (e.g. clarifying what they want). Provide a clear question and 2-4 short options. The visitor can also type their own answer.",
    inputSchema: z.object({
      question: z.string().describe("The question to ask the visitor."),
      options: z
        .array(z.string())
        .min(2)
        .max(4)
        .describe("2-4 short, distinct options to choose from."),
    }),
  }),

  search_interests: tool({
    description:
      "Search the owner's research interests and personal hobbies. Use for questions about what they like, work on, or do outside of work.",
    inputSchema: z.object({
      query: z.string().optional().describe("Keywords to match against interests."),
      limit: z.number().int().min(1).max(20).optional().default(5),
    }),
    execute: async ({ query, limit }) => {
      const results = rankByKeywords(
        getInterests(),
        query,
        (i) => `${i.category} ${i.content} ${(i.tags ?? []).join(" ")}`,
        limit,
      );
      return { count: results.length, interests: results };
    },
  }),
};

/**
 * Per-session memory tools, built per request with the caller's sessionId so
 * facts never leak across visitors. The bot can add, update, and delete facts;
 * each fact has a stable id (shown with [brackets] in the system prompt) that
 * update/delete target. Memory is read back into the prompt on later turns.
 */
export function makeMemoryTools(sessionId: string) {
  return {
    remember: tool({
      description:
        "Store a short NEW fact about the current visitor for the rest of this session — e.g. their name, role, or what they're interested in — so you can personalize later replies. Prefer update_memory over storing a near-duplicate of an existing fact. Do NOT store sensitive personal data.",
      inputSchema: z.object({
        fact: z
          .string()
          .describe(
            "A concise fact to remember, e.g. 'The visitor is a recruiter interested in NLP roles.'",
          ),
      }),
      execute: async ({ fact }) => {
        const item = await addMemory(sessionId, fact);
        return item ? { ok: true, id: item.id, fact: item.fact } : { ok: false };
      },
    }),

    update_memory: tool({
      description:
        "Correct or refine an EXISTING remembered fact, identified by its id (shown in [brackets] in your memory list). Use this instead of adding a duplicate when something you know about the visitor changes.",
      inputSchema: z.object({
        id: z
          .string()
          .describe("The id of the fact to update (the [bracketed] id in your memory list)."),
        fact: z.string().describe("The new text for this fact."),
      }),
      execute: async ({ id, fact }) => {
        const ok = await updateMemory(sessionId, id, fact);
        return ok ? { ok: true, id, fact } : { ok: false, error: "not_found", id };
      },
    }),

    delete_memory: tool({
      description:
        "Delete a remembered fact by its id (shown in [brackets] in your memory list) when it's outdated or wrong, or when the visitor asks you to forget it.",
      inputSchema: z.object({
        id: z
          .string()
          .describe("The id of the fact to delete (the [bracketed] id in your memory list)."),
      }),
      execute: async ({ id }) => {
        await deleteMemory(sessionId, [id]);
        return { ok: true, id };
      },
    }),
  };
}
