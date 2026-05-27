import type { NextConfig } from "next";
import path from "path";
import { withBotId } from "botid/next/config";

const nextConfig: NextConfig = {
  // Pin the workspace root so Turbopack/file tracing doesn't guess it when the
  // app runs inside the Docker bind mount.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Allow the dev server (HMR / dev resources) to be reached from non-localhost
  // origins — this app is viewed via the server's IP. Without this, Next 16
  // blocks the dev WebSocket cross-origin and the client never hydrates.
  allowedDevOrigins: ["10.0.0.57", "149.118.67.88"],
};

// withBotId sets up the proxy rewrites BotID needs (so ad-blockers can't disable it).
export default withBotId(nextConfig);
