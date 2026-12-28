type Headers = { get(name: string): string | null };

/**
 * The visitor's own address, for rate limits. Render sits behind Cloudflare, which sets CF-Connecting-IP.
 * There the last entry of X-Forwarded-For can be a proxy, which would put every visitor under one limit.
 * Other hosts may set X-Real-IP. Failing that, the last X-Forwarded-For entry is the hardest to fake.
 */
export const addressOf = (headers: Headers): string =>
  headers.get("cf-connecting-ip")?.trim() ||
  headers.get("x-real-ip")?.trim() ||
  headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
  "local";

/** The proxy talks plain http to this server, so only this header says whether the visitor used https. */
export const isHttps = (headers: Headers): boolean =>
  headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https";
