import toolsData from "@/data/tools.json";

export const categories = ["AI Tools", "Productivity", "Developer Tools", "Marketing", "Finance", "Design"] as const;
export const pricingModels = ["One-Time", "Free", "Freemium", "Paid"] as const;
export const platforms = ["Web", "AI", "Chrome Extension", "API / MCP"] as const;
export const popularAlternatives = ["Notion", "Airtable", "Stripe", "Linear", "Zapier"] as const;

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
}

const pricingCodes: Record<string, PricingModel> = { O: "One-Time", F: "Free", M: "Freemium", P: "Paid" };
const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Catalog rows: [name, domain, tagline, pricing code, alternatives, platform flags ("I" = API, "E" = extension)]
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
      platforms: ["Web", ...extra],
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

/** Newest submissions first, then a spread across the catalog. */
export const recentlyIndexed: Tool[] = [...[...listings].reverse(), ...indexed.filter((_, i) => i % 8 === 0)].slice(0, 14);

export function linkRel(tool: Tool): string {
  return tool.editorial || tool.tier === "standard" ? "nofollow noopener" : "sponsored noopener";
}
