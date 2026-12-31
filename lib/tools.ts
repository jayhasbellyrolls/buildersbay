import toolsData from "@/data/tools.json";
import type { SubmissionRow } from "@/lib/supabase";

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
  logoUrl?: string;
  screenshotUrl?: string;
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
export const slugify = (name: string) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Listings grouped by the product they replace, keyed by its slug ("Google Analytics" → "google-analytics").
 * Spellings that slugify the same share a group, named after the first one seen.
 */
export function alternativeGroups(list: Tool[]): Map<string, { name: string; tools: Tool[] }> {
  const groups = new Map<string, { name: string; tools: Tool[] }>();
  for (const tool of list) {
    for (const name of tool.alternativesTo) {
      const slug = slugify(name);
      if (!slug) continue;
      const group = groups.get(slug) ?? { name: name.trim(), tools: [] };
      if (!group.tools.includes(tool)) group.tools.push(tool);
      groups.set(slug, group);
    }
  }
  return groups;
}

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
export function findListing(url: string, name: string, catalog: Tool[] = tools): Tool | undefined {
  let key: string;
  try {
    key = siteKey(url);
  } catch {
    return undefined;
  }
  const matches = catalog.filter((t) => siteKey(t.url) === key);
  const trim = (value: string) => value.replace(/\/$/, "");
  return (
    matches.find((t) => trim(t.url) === trim(url)) ??
    matches.find((t) => t.name.toLowerCase() === name.toLowerCase()) ??
    matches[0]
  );
}

/** The listing a claim replaces, if any. The public merge and the admin preview both use this, so they agree. */
export function claimTarget(row: Pick<SubmissionRow, "slug" | "url" | "name">, catalog: Tool[]): Tool | undefined {
  return catalog.find((t) => t.slug === row.slug) ?? findListing(row.url, row.name, catalog);
}

/**
 * True if the email's domain is the website's domain, or one is a subdomain of the other.
 * A hint for review, not proof of ownership: the address itself is never verified.
 */
export function emailMatchesSite(email: string, url: string): boolean {
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase().replace(/\.$/, "");
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return false;
  }
  // On a shared host, having the host's email says nothing about one page on it.
  if (sharedHosts.includes(host) || !domain.includes(".")) return false;
  return domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`);
}

/** What a reviewer needs to judge a claim. */
export type ClaimCheck = { emailMatches: boolean; existing: Tool | null };

/** Newest submissions first, then a spread across the catalog. */
export const recentlyIndexed: Tool[] = [...[...listings].reverse(), ...indexed.filter((_, i) => i % 8 === 0)].slice(0, 14);

/** A list column may come back as an array, or as text holding JSON or comma-separated values. */
function toList(value: unknown): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  if (value.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // not JSON, so read it as comma-separated
    }
  }
  return value.split(",").map((v) => v.trim()).filter(Boolean);
}

/**
 * The static catalog plus published submissions (oldest first). A claim replaces the listing it matches,
 * keeping that listing's slug so its profile URL doesn't change.
 */
export function mergeSubmissions(base: Tool[], rows: SubmissionRow[]): Tool[] {
  const merged = [...base];
  for (const row of rows) {
    const match = row.is_claim ? claimTarget(row, merged) : undefined;
    const index = match ? merged.indexOf(match) : -1;
    const old = merged[index];
    const free = row.tier === "standard";
    const slug = old?.slug ?? row.slug;
    const tool: Tool = {
      id: slug,
      slug,
      name: row.name,
      tagline: row.tagline,
      description: row.description,
      url: row.url,
      category: row.category as Category,
      platforms: (row.platforms ? toList(row.platforms) : ["Web"]) as Platform[],
      pricingModel: row.pricing_model as PricingModel,
      alternativesTo: toList(row.alternatives_to),
      // A free claim must not downgrade the listing.
      tier: free && old ? old.tier : row.tier,
      upvotes: Math.max(row.upvotes ?? 0, old?.upvotes ?? 0),
      dofollow: !free || (old?.dofollow ?? false),
      editorial: free ? old?.editorial : false,
      pinnedUntil: row.pinned_until ?? (free ? old?.pinnedUntil : undefined),
      logoUrl: row.logo_url || old?.logoUrl,
      screenshotUrl: row.screenshot_url || old?.screenshotUrl,
    };
    if (old) merged[index] = tool;
    else if (!merged.some((t) => t.slug === slug)) merged.push(tool);
  }
  return merged;
}

export function linkRel(tool: Tool): string {
  return tool.editorial || tool.tier === "standard" ? "nofollow noopener" : "sponsored noopener";
}
