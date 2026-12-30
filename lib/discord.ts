/** Posts a short alert to Discord. Never throws, and does nothing without DISCORD_WEBHOOK_URL. */
export async function notifyDiscordError(context: string, error: unknown, extra?: Record<string, string>): Promise<void> {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;
  try {
    const message = error instanceof Error ? error.message : String(error);
    const details = Object.entries(extra ?? {}).map(([key, value]) => `${key}: ${value}`);
    const content = [`🚨 **${context}**`, message, ...details].join("\n").slice(0, 1900);
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Error text can echo user input, so mentions like @everyone are turned off.
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      // A slow Discord must not stall the request.
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // An alert failure must not change the response.
  }
}
