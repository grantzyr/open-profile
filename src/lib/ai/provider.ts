import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";

/**
 * Model provider — OpenRouter's official AI SDK provider. Model is chosen via
 * AMA_MODEL (a `creator/model` slug, e.g. "minimax/minimax-m2.5"). The optional
 * HTTP-Referer / X-OpenRouter-Title headers attribute usage to the site on
 * OpenRouter's leaderboards.
 *
 * OpenRouter-specific options (reasoning, provider routing, model fallbacks,
 * usage accounting) are available per-call via providerOptions.openrouter or a
 * model's extraBody if needed later.
 */

const DEFAULT_MODEL = "openai/gpt-4o-mini";
const SITE_URL = "https://example.com";
const SITE_NAME = "Open Profile";

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  headers: {
    "HTTP-Referer": SITE_URL,
    "X-OpenRouter-Title": SITE_NAME,
  },
});

export function amaModel(): LanguageModel {
  return openrouter(process.env.AMA_MODEL ?? DEFAULT_MODEL);
}
