import { launchTiers, type LaunchTierId } from "@/lib/launchTiers";
import { categories, pricingModels, tools, type Category, type PricingModel, type Tool } from "@/lib/tools";

export interface Submission {
  name: string;
  url: string;
  tagline: string;
  description: string;
  category: Category;
  pricingModel: PricingModel;
  alternativesTo: string;
  founderEmail: string;
  tier: LaunchTierId;
}

type Validated = { ok: true; submission: Submission } | { ok: false; error: string };

export function validateSubmission(input: unknown): Validated {
  const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string).trim() : "");
  const fail = (error: string): Validated => ({ ok: false, error });

  const limits = { name: 60, url: 500, tagline: 100, description: 1000, alternativesTo: 200, founderEmail: 254 };
  for (const [key, max] of Object.entries(limits)) {
    if (text(key).length > max) return fail(`${key} must be ${max} characters or fewer.`);
    if (key !== "alternativesTo" && !text(key)) return fail(`${key} is required.`);
  }

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text("url")) ? text("url") : `https://${text("url")}`);
  } catch {
    return fail("Enter a valid website URL.");
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || url.href.length > 500) {
    return fail("Enter a valid website URL.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text("founderEmail"))) return fail("Enter a valid email address.");

  const category = categories.find((c) => c === data.category);
  const pricingModel = pricingModels.find((p) => p === data.pricingModel);
  const tier = launchTiers.find((t) => t.id === data.tier)?.id;
  if (!category || !pricingModel || !tier) return fail("Choose a category, pricing model and launch tier.");

  return {
    ok: true,
    submission: {
      name: text("name"),
      url: url.href,
      tagline: text("tagline"),
      description: text("description"),
      category,
      pricingModel,
      alternativesTo: text("alternativesTo"),
      founderEmail: text("founderEmail"),
      tier,
    },
  };
}

/** Stripe metadata values max out at 500 characters, so the description travels in two parts. */
export function toMetadata({ description, ...rest }: Submission): Record<string, string> {
  let cut = Math.min(500, description.length);
  if (description.length > 500) {
    // Avoid cutting next to a space (it could be trimmed) or through an emoji.
    const unsafe = /[\s\uD800-\uDFFF]/;
    while (cut > description.length - 500 && (unsafe.test(description[cut - 1]) || unsafe.test(description[cut]))) cut--;
  }
  return { ...rest, desc_1: description.slice(0, cut), desc_2: description.slice(cut) };
}

export function fromMetadata(metadata: Record<string, string> | null): Validated {
  return validateSubmission({ ...metadata, description: `${metadata?.desc_1 ?? ""}${metadata?.desc_2 ?? ""}` });
}

/** A ready-to-paste entry for data/tools.json. */
export function toToolsJson(s: Submission): string {
  const base =
    s.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    new URL(s.url).hostname.replace(/\./g, "-");
  let slug = base;
  for (let n = 2; tools.some((t) => t.slug === slug); n++) slug = `${base}-${n}`;

  const tool: Tool = {
    id: slug,
    slug,
    name: s.name,
    tagline: s.tagline,
    description: s.description,
    url: s.url,
    category: s.category,
    platforms: ["Web"],
    pricingModel: s.pricingModel,
    alternativesTo: s.alternativesTo.split(",").map((a) => a.trim()).filter(Boolean),
    tier: s.tier,
    upvotes: 1,
    dofollow: s.tier !== "standard",
  };
  return JSON.stringify(tool, null, 2);
}
