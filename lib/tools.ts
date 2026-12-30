import toolsData from "@/data/tools.json";

export const categories = ["AI Tools", "Productivity", "Developer Tools", "Marketing", "Finance", "Design"] as const;
export const pricingModels = ["One-Time", "Free", "Freemium", "Paid"] as const;
export const platforms = ["Web", "Mac", "AI", "Chrome Extension", "API / MCP"] as const;

export type Category = (typeof categories)[number];
export type PricingModel = (typeof pricingModels)[number];
export type Platform = (typeof platforms)[number];
export type Tier = "pinned" | "sponsored" | "fast-track" | "standard";

export interface Tool {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  url: string;
  category: Category;
  platforms: Platform[];
  pricingModel: PricingModel;
  alternativesTo: string[];
  tier: Tier;
  upvotes: number;
  dofollow: boolean;
  /** Picked by BuildersBay, not submitted or paid for by the company. */
  editorial?: boolean;
  /** ISO timestamp. After this, a pinned listing is shown as standard. */
  pinnedUntil?: string;
}

/** Downgrades listings whose pin has run out. */
export function expirePins(list: Tool[], now: number): Tool[] {
  return list.map((tool) =>
    tool.pinnedUntil && Date.parse(tool.pinnedUntil) <= now && tool.tier === "pinned" ? { ...tool, tier: "standard" } : tool,
  );
}

export const isPaidPin = (tool: Tool) => tool.tier === "pinned" && !tool.editorial;

/** Paid pins, then picks and sponsors, then fast-track, then standard. */
export function tierRank(tool: Tool): number {
  if (isPaidPin(tool)) return 0;
  if (tool.tier === "pinned" || tool.tier === "sponsored") return 1;
  return tool.tier === "fast-track" ? 2 : 3;
}

export const byPlacement = (a: Tool, b: Tool) => tierRank(a) - tierRank(b) || b.upvotes - a.upvotes;

const pricingCodes: Record<string, PricingModel> = { O: "One-Time", F: "Free", M: "Freemium", P: "Paid" };
const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Catalog rows: [name, domain, tagline, pricing code, alternatives, platform flags ("I" = API, "E" = extension, "X" = macOS app, not web)]
const indexed: Tool[] = Object.entries(toolsData.groups).flatMap(([category, rows]) =>
  (rows as string[][]).map(([name, domain, tagline, price, alternatives, flags = ""]) => {
    const slug = slugify(name);
    const tier: Tier = toolsData.pinned.includes(slug) ? "pinned" : toolsData.sponsored.includes(slug) ? "sponsored" : "standard";
    const extra: Platform[] = [
      ...(category === "AI Tools" ? ["AI" as const] : []),
      ...(flags.includes("E") ? ["Chrome Extension" as const] : []),
      ...(flags.includes("I") ? ["API / MCP" as const] : []),
    ];
    return {
      id: slug,
      slug,
      name,
      tagline,
      description: `${tagline}.`,
      url: `https://${domain}`,
      category: category as Category,
      platforms: [flags.includes("X") ? "Mac" : "Web", ...extra],
      pricingModel: pricingCodes[price],
      alternativesTo: alternatives ? alternatives.split(",") : [],
      tier,
      upvotes: 0,
      dofollow: false,
      editorial: true,
    };
  }),
);

// Founder submissions go in "listings" as full objects.
const listings = toolsData.listings as Tool[];
export const tools: Tool[] = [...indexed, ...listings];

const alternativeCounts = new Map<string, number>();
for (const name of tools.flatMap((t) => t.alternativesTo)) alternativeCounts.set(name, (alternativeCounts.get(name) ?? 0) + 1);

export const popularAlternatives = [...alternativeCounts]
  .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
  .slice(0, 8)
  .map(([name]) => name);

export const maxAlternatives = 10;

/** The only values accepted in alternativesTo. Commas are the transport separator, so names with one are left out. */
export const alternativeOptions = [
  ...new Map(
    [...tools.map((t) => t.name), ...alternativeCounts.keys()]
      .map((name) => name.trim())
      .filter((name) => name && !name.includes(","))
      .map((name): [string, string] => [name.toLowerCase(), name]),
  ).values(),
].sort((a, b) => a.localeCompare(b));

// Many unrelated products live on these hosts, so the path is part of their identity.
const sharedHosts = ["github.com", "gumroad.com", "chromewebstore.google.com", "apps.apple.com", "play.google.com"];

function siteKey(url: string): string {
  const { hostname, pathname, search } = new URL(url);
  const host = hostname.replace(/^www\./, "").replace(/\.$/, "");
  return sharedHosts.includes(host) ? host + pathname.replace(/\/$/, "") + search : host;
}

/** The existing listing for a website, if any. URL, then name, break ties between listings on one domain. */
export function findListing(url: string, name: string): Tool | undefined {
  let key: string;
  try {
    key = siteKey(url);
  } catch {
    return undefined;
  }
  const matches = tools.filter((t) => siteKey(t.url) === key);
  const trim = (value: string) => value.replace(/\/$/, "");
  return (
    matches.find((t) => trim(t.url) === trim(url)) ??
    matches.find((t) => t.name.toLowerCase() === name.toLowerCase()) ??
    matches[0]
  );
}

/** Newest submissions first, then a spread across the catalog. */
export const recentlyIndexed: Tool[] = [...[...listings].reverse(), ...indexed.filter((_, i) => i % 8 === 0)].slice(0, 14);

export function linkRel(tool: Tool): string {
  return tool.editorial || tool.tier === "standard" ? "nofollow noopener" : "sponsored noopener";
}
