import { launchTiers, type LaunchTierId } from "@/lib/launchTiers";
import {
  alternativeOptions,
  categories,
  findListing,
  maxAlternatives,
  platforms,
  pricingModels,
  tools,
  type Category,
  type PricingModel,
  type Tool,
} from "@/lib/tools";

export interface Submission {
  name: string;
  url: string;
  tagline: string;
  description: string;
  category: Category;
  pricingModel: PricingModel;
  alternativesTo: string;
  /** Comma-separated, like alternativesTo, so it fits Stripe metadata. */
  platforms: string;
  /** Unlisted alternative, for manual review only. */
  suggestion: string;
  claim?: boolean;
  founderEmail: string;
  tier: LaunchTierId;
  /** Set when a founder already in the free queue pays to upgrade. */
  isUpgrade?: boolean;
}

type Validated = { ok: true; submission: Submission } | { ok: false; error: string };

// Whole words only, so names like "Scunthorpe" or "Dickinson" pass.
const blockedWords =
  /^(fuck|fucker|fucking|motherfucker|shit|bullshit|bitch|asshole|cunt|bastard|whore|slut|nigger|nigga|faggot|retard|kike|spic|chink|tranny)(s|es)?$/;

/** True if any public field contains a blocked word. */
export function isFlagged(s: Pick<Submission, "name" | "tagline" | "description" | "url" | "alternativesTo" | "suggestion">): boolean {
  let url = s.url;
  try {
    url = decodeURIComponent(url);
  } catch {
    // keep the encoded form
  }
  return [s.name, s.tagline, s.description, url, s.alternativesTo, s.suggestion]
    .join(" ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((word) => blockedWords.test(word));
}

/** Removes invisible characters and turns control characters and newlines into spaces. */
export const cleanText = (value: string) =>
  value
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, " ")
    .trim();

const list = (value: string) => value.split(",").map((v) => v.trim()).filter(Boolean);

/**
 * catalogChecks depend on the current tools.json. They are off for paid orders being read back from Stripe,
 * which passed them at checkout and must not fail because the catalog changed since.
 */
export function validateSubmission(input: unknown, { catalogChecks = true } = {}): Validated {
  const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? cleanText(data[key] as string) : "");
  const fail = (error: string): Validated => ({ ok: false, error });

  const limits = { name: 60, url: 500, tagline: 100, description: 1000, alternativesTo: 400, platforms: 100, suggestion: 80, founderEmail: 254 };
  const optional = ["alternativesTo", "platforms", "suggestion"];
  for (const [key, max] of Object.entries(limits)) {
    if (text(key).length > max) return fail(`${key} must be ${max} characters or fewer.`);
    if (!optional.includes(key) && !text(key)) return fail(`${key} is required.`);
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
  // No logins in the address (user@host) and no bare IP addresses.
  if (url.username || url.password || url.hostname.startsWith("[") || /^\d+(\.\d+){3}$/.test(url.hostname)) {
    return fail("Enter your website’s domain name, without a login or IP address.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text("founderEmail"))) return fail("Enter a valid email address.");

  const category = categories.find((c) => c === data.category);
  const pricingModel = pricingModels.find((p) => p === data.pricingModel);
  const tier = launchTiers.find((t) => t.id === data.tier)?.id;
  if (!category || !pricingModel || !tier) return fail("Choose a category, pricing model and launch tier.");

  let alternatives = [...new Set(list(text("alternativesTo")))];
  const claim = data.claim === true || data.claim === "1";
  if (catalogChecks) {
    const canonical = alternatives.map((a) => alternativeOptions.find((o) => o.toLowerCase() === a.toLowerCase()));
    if (canonical.includes(undefined)) return fail("Choose alternatives from the list, or use the suggestion field.");
    alternatives = [...new Set(canonical as string[])];
    if (alternatives.length > maxAlternatives) return fail(`Choose up to ${maxAlternatives} alternatives.`);

    const existing = findListing(url.href, text("name"));
    if (claim && !existing) return fail("To claim a listing, keep its website address. Email us if it has moved.");
    if (!claim && existing) {
      return fail(`${existing.name} is already listed with this website. Claim or boost it at /tool/${existing.slug}`);
    }
  }
  const chosen = list(text("platforms"));
  const validPlatforms = platforms.filter((p) => chosen.includes(p));

  return {
    ok: true,
    submission: {
      name: text("name"),
      url: url.href,
      tagline: text("tagline"),
      description: text("description"),
      category,
      pricingModel,
      alternativesTo: alternatives.join(","),
      platforms: (validPlatforms.length ? validPlatforms : ["Web"]).join(","),
      suggestion: text("suggestion"),
      ...(claim && { claim }),
      founderEmail: text("founderEmail"),
      tier,
      ...((data.isUpgrade === true || data.isUpgrade === "true") && { isUpgrade: true }),
    },
  };
}

/** Stripe metadata values max out at 500 characters, so the description travels in two parts. */
export function toMetadata({ description, isUpgrade, claim, ...rest }: Submission): Record<string, string> {
  let cut = Math.min(500, description.length);
  if (description.length > 500) {
    // Avoid cutting next to a space (it could be trimmed) or through an emoji.
    const unsafe = /[\s\uD800-\uDFFF]/;
    while (cut > description.length - 500 && (unsafe.test(description[cut - 1]) || unsafe.test(description[cut]))) cut--;
  }
  return {
    ...rest,
    desc_1: description.slice(0, cut),
    desc_2: description.slice(cut),
    ...(isUpgrade && { isUpgrade: "true" }),
    ...(claim && { claim: "1" }),
  };
}

export function fromMetadata(metadata: Record<string, string> | null): Validated {
  return validateSubmission(
    { ...metadata, description: `${metadata?.desc_1 ?? ""}${metadata?.desc_2 ?? ""}` },
    { catalogChecks: false },
  );
}

/** A ready-to-paste entry for data/tools.json. A pin runs 30 days from `from`. */
export function toToolsJson(s: Submission, from = new Date()): string {
  const base =
    s.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    new URL(s.url).hostname.replace(/\./g, "-");
  // A claim replaces the existing entry, so it keeps that entry's slug and votes.
  const existing = s.claim ? findListing(s.url, s.name) : undefined;
  let slug = existing?.slug ?? base;
  for (let n = 2; !existing && tools.some((t) => t.slug === slug); n++) slug = `${base}-${n}`;
  // A free claim must not downgrade the listing.
  const tier = existing && s.tier === "standard" ? existing.tier : s.tier;

  const tool: Tool = {
    id: slug,
    slug,
    name: s.name,
    tagline: s.tagline,
    description: s.description,
    url: s.url,
    category: s.category,
    platforms: list(s.platforms) as Tool["platforms"],
    pricingModel: s.pricingModel,
    alternativesTo: list(s.alternativesTo),
    tier,
    upvotes: existing?.upvotes ?? 1,
    dofollow: s.tier !== "standard" || (existing?.dofollow ?? false),
    ...(s.tier === "standard" && existing?.editorial && { editorial: true }),
    ...(s.tier === "pinned" && { pinnedUntil: new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() }),
  };
  return JSON.stringify(tool, null, 2);
}
