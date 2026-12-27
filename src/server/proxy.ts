type Headers = { get(name: string): string | null };

/**
 * The visitor's own address, for rate limits. Railway's proxy puts it in X-Real-IP.
 * Elsewhere the last entry of X-Forwarded-For is the one added by the nearest proxy, so it is the hardest to fake.
 */
export const addressOf = (headers: Headers): string =>
  headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

/** The proxy talks plain http to this server, so only this header says whether the visitor used https. */
export const isHttps = (headers: Headers): boolean =>
  headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https";
