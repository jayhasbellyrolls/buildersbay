import type { LaunchTierId } from "@/lib/launchTiers";
import type { Platform } from "@/lib/tools";

/** The unfinished submit form, kept in this tab so a trip to Stripe and back doesn't wipe it. */
export interface Draft {
  /** The URL prefill and requested tier the form was opened with. */
  entry: string;
  entryTier: string;
  claim: string;
  form: {
    name: string;
    url: string;
    tagline: string;
    description: string;
    category: string;
    pricingModel: string;
    suggestion: string;
    founderEmail: string;
    logoUrl: string;
    screenshotUrl: string;
  };
  alternatives: string[];
  platforms: Platform[];
  tier: LaunchTierId;
  /** Set when this website already joined the free queue, so a later payment is marked as an upgrade. */
  queuedUrl: string;
}

const key = "buildersbay:submit-draft";

// Storage can be blocked or full, and the form must keep working without it.
export function readDraft(): Draft | null {
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as Draft | null;
    return draft?.form && Array.isArray(draft.alternatives) && Array.isArray(draft.platforms) ? draft : null;
  } catch {
    return null;
  }
}

export function writeDraft(draft: Draft) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearDraft() {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}
