const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 10;
const hits = new Map<string, number[]>();

/**
 * Returns a 429 response once an IP passes 10 requests in 10 minutes, otherwise null.
 * The count lives in memory: it resets on restart and each server instance keeps its own.
 */
export function rateLimit(request: Request): Response | null {
  // Set by the hosting proxy. Without a trusted proxy, clients can fake these headers.
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const now = Date.now();

  if (hits.size > 5000) {
    for (const [key, times] of hits) if (now - times[times.length - 1] >= WINDOW_MS) hits.delete(key);
  }

  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= LIMIT) {
    const retryAfter = Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
    return Response.json(
      { error: "Too many requests. Wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  hits.set(ip, [...recent, now]);
  return null;
}
