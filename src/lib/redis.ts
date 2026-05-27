import { Redis } from "@upstash/redis";

/**
 * Single Upstash Redis (REST) client shared by the KB cache, rate limiter, and
 * session memory. REST transport works in serverless/edge with no connection
 * pooling to manage.
 */
function createRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not set. See .env.example.",
    );
  }
  return new Redis({ url, token });
}

const globalForRedis = globalThis as unknown as { redis?: Redis };

export const redis = globalForRedis.redis ?? createRedis();
if (process.env.NODE_ENV !== "production") globalForRedis.redis = redis;
