import { initBotId } from "botid/client/core";

// Only enable BotID in production (Vercel). In local dev the challenge proxy
// can't reach Vercel's bot-protection, so the client would block the request
// before it ever hits our backend — skip it so dev works normally.
if (process.env.NODE_ENV === "production") {
  initBotId({
    protect: [
      { path: "/api/chat", method: "POST" },
      { path: "/api/compact", method: "POST" },
    ],
  });
}
