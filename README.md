# open-profile

[![GitHub Sponsors](https://img.shields.io/github/sponsors/grantzyr?label=Sponsor&logo=GitHub&color=ea4aaa)](https://github.com/sponsors/grantzyr)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)

An open-source, AI-augmented personal / academic homepage template.

A single-page site with a scramble-text name animation, a slide-in news drawer, no-flash light/dark theming, and a built-in **"Ask Me Anything"** chat that answers visitor questions about you — grounded in your own JSON knowledge base (profile, publications, news, interests) with per-visitor session memory and rate limiting.

Everything that's "you" lives in a handful of JSON files under `src/data/` and is bundled at build time — no CMS, no database for content.

## Tech stack

| Concern            | Choice                                                         |
| ------------------ | -------------------------------------------------------------- |
| Framework          | Next.js 16 (App Router) + React 19                             |
| Styling            | Tailwind CSS v4                                                |
| Components         | shadcn/ui on top of `@base-ui/react`                           |
| Animation          | Motion (free core) — scramble runs on its frame loop           |
| Icons              | lucide-react + custom outline brand marks                      |
| Theming            | next-themes (class strategy, no flash)                         |
| Chat / AI          | Vercel AI SDK (`ai`, `@ai-sdk/react`) via OpenRouter           |
| Session / limiter  | Upstash Redis (REST) + `@upstash/ratelimit`                    |
| Bot protection     | Vercel BotID                                                   |
| Validation         | Zod                                                            |
| Markdown stream    | streamdown                                                     |
| Analytics          | `@vercel/analytics`, `@vercel/speed-insights`                  |
| Package manager    | Bun                                                            |
| Dev runtime        | Docker (`node:22`, Next.js runs on Node)                       |
| Deploy             | Vercel                                                         |

## Quick start

### With Docker (recommended)

```sh
cp .env.example .env.local      # fill in keys (see below)
docker compose up               # http://localhost:3000 (hot reload)
docker compose down             # stop
```

The container uses **Bun** to install dependencies and **Node** as the Next.js runtime (the `next` binary uses a node shebang) — the most reliable combo on arm64. The source tree is bind-mounted; `node_modules` and `.next` live in container volumes so they don't clobber the host.

> The dev container sets `NODE_ENV=development`. 
> Don't run `next build` inside it — production builds must run with `NODE_ENV=production` (Vercel does this automatically). 
> To verify a production build locally:
>
> ```sh
> docker compose exec -e NODE_ENV=production app bunx next build
> ```

### Without Docker

```sh
bun install
cp .env.example .env.local
bun run dev
```

## Configuration

### Environment variables (`.env.local`)

```
# Model — OpenRouter
OPENROUTER_API_KEY=
AMA_MODEL=minimax/minimax-m2.5   # any creator/model slug

# Session memory (48h) + rate limiting — Upstash Redis (REST)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

The chat experience requires both an OpenRouter key and an Upstash Redis pair. Without them the page still renders, but the AMA panel will fail to respond.

### Your content

Edit the five JSON files under [`src/data/`](src/data/). Every value that ships in this template is a `"replace me"` placeholder so you can find-and-replace them all:

| File                | What it holds                                          |
| ------------------- | ------------------------------------------------------ |
| `metadata.json`     | Display name, hover name, role, socials (scholar/email/github) |
| `profile.json`      | Bio / education / current work facts the bot can cite  |
| `news.json`         | Dated news entries (optionally linked to publications) |
| `publications.json` | Paper records (title, authors, venue, year, abstract, tags) |
| `interests.json`    | Research interests and hobbies                         |

A few code files also carry placeholders or persona-specific copy you'll want to swap out:

| File                                              | What to edit                                                  |
| ------------------------------------------------- | ------------------------------------------------------------- |
| `src/components/intro-text.tsx`                   | Hero intro paragraphs — display name, role, org link          |
| `src/components/chat/chat-experience.tsx`         | `SUGGESTIONS` — starter questions shown above the chat input  |
| `src/lib/ai/provider.ts`                          | `SITE_URL` / `SITE_NAME` — OpenRouter attribution headers     |
| `src/lib/kb/index.ts`                             | Example owner name in JSDoc comments (cosmetic)               |
| `public/favicon.svg`, `public/favicon.ico`        | Your own favicon                                              |

## Project structure

```
src/
├── app/
│   ├── api/                 # AMA chat route + supporting endpoints
│   ├── layout.tsx           # ThemeProvider, Vercel analytics
│   ├── page.tsx             # homepage: intro, socials, news drawer, chat stage
│   └── globals.css          # Tailwind v4 + theme tokens
├── components/
│   ├── header.tsx           # sticky header + scrambling logo
│   ├── intro-text.tsx       # intro paragraphs (edit these)
│   ├── name-button.tsx      # name with scramble-on-hover
│   ├── scramble-text.tsx    # generic scramble animation
│   ├── scramble-group.tsx   # scrambles all descendants together
│   ├── sidebar.tsx          # news drawer + chat stage layout
│   ├── theme-provider.tsx
│   ├── theme-toggle.tsx
│   ├── chat/                # AMA chat UI (messages, input, memory dialog…)
│   └── ui/                  # shadcn primitives
├── lib/
│   ├── ai/                  # provider, system prompt, tool definitions
│   ├── chat/                # client-side chat hook + session helpers
│   ├── kb/                  # in-memory knowledge base over src/data/*.json
│   ├── memory.ts            # per-visitor session memory (Redis-backed)
│   ├── ratelimit.ts         # request limiter
│   ├── redis.ts             # Upstash client
│   ├── scramble.ts          # rAF scramble loop
│   └── utils.ts             # cn() helper
└── data/                    # YOUR CONTENT (replace these)
```

## How the AMA bot works

The knowledge base is a handful of JSON files bundled into the app at build time — there's no search engine or vector store. The bot is given a small set of read-only tools (`get_profile`, `search_publications`, `get_publication`, `get_news`, `search_interests`, plus `ask_user_question` for clarification); each tool pulls a whole (tiny) category and keyword-ranks it in JS. Per-visitor session memory (`remember` / `update_memory` / `delete_memory`) is the only write path and lives in Upstash Redis with a 48-hour TTL.

Update content by editing `src/data/*.json` and redeploying — no DB migration.

## Adding shadcn components

```sh
docker compose exec app bunx shadcn@latest add <component>
```

## Notes / known deviations

- The news drawer uses shadcn's `Sheet` (a modal overlay with backdrop), which differs from a non-modal "push" drawer by design.
- lucide-react v1 dropped brand logos, so Google Scholar and GitHub use custom outline marks drawn in lucide's style (`src/components/icons.tsx`).
- The scramble animation runs on Motion's free core frame loop. Motion's official `ScrambleText` is a paid Motion+ component and is intentionally not used.

## License

[**AGPL-3.0-or-later**](LICENSE).

This is a strong copyleft license: if you modify this code and run it as a network service (e.g. deploy your own personal site based on it), you must make your modified source available to your users under the same license. See the [LICENSE](LICENSE) file for the full text.
