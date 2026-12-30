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
  logoUrl: string;
  screenshotUrl: string;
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
export function validateSubmission(
  input: unknown,
  { catalogChecks = true, catalog = tools }: { catalogChecks?: boolean; catalog?: Tool[] } = {},
): Validated {
  const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? cleanText(data[key] as string) : "");
  const fail = (error: string): Validated => ({ ok: false, error });

  // [field, max length, label used in errors, message when a required field is empty]
  const limits: [string, number, string, string?][] = [
    ["name", 60, "tool name", "Add your tool’s name."],
    ["url", 500, "website URL", "Add your website URL."],
    ["tagline", 100, "tagline", "Add a short tagline."],
    ["description", 1000, "description", "Add a description of your tool."],
    ["alternativesTo", 500, "list of alternatives"],
    ["platforms", 100, "list of platforms"],
    ["suggestion", 80, "suggested alternative"],
    ["founderEmail", 254, "email address", "Add your email address so we can reach you."],
  ];
  for (const [key, max, label, missing] of limits) {
    if (text(key).length > max) return fail(`Keep the ${label} to ${max} characters or fewer.`);
    if (missing && !text(key)) return fail(missing);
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

    const existing = findListing(url.href, text("name"), catalog);
    if (claim && !existing) return fail("To claim a listing, keep its website address. Email us if it has moved.");
    if (!claim && existing) {
      return fail(`${existing.name} is already listed with this website. Claim or boost it at /tool/${existing.slug}`);
    }
  }
  // Optional images. Only https links that fit in Stripe metadata are accepted.
  const images = { logoUrl: "", screenshotUrl: "" };
  for (const [key, label] of [["logoUrl", "logo"], ["screenshotUrl", "screenshot"]] as const) {
    const value = text(key);
    if (!value) continue;
    const parsed = URL.canParse(value) ? new URL(value) : null;
    if (parsed?.protocol === "https:" && parsed.href.length <= 500) images[key] = parsed.href;
    else if (catalogChecks) return fail(`Use an https link of up to 500 characters for the ${label}, or leave it empty.`);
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
      ...images,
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

