import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SubmissionStatus = "pending" | "approved" | "declined";

/** A row of the `submissions` table. */
export interface SubmissionRow {
  id: string;
  slug: string;
  name: string;
  url: string;
  tagline: string;
  description: string;
  logo_url: string | null;
  screenshot_url: string | null;
  category: string;
  platforms: string[] | null;
  pricing_model: string;
  alternatives_to: string[] | null;
  founder_email: string;
  tier: "standard" | "fast-track" | "pinned";
  status: SubmissionStatus;
  publish_at: string | null;
  pinned_until: string | null;
  upvotes: number | null;
  is_claim: boolean | null;
  stripe_session_id: string | null;
  created_at: string;
}

let client: SupabaseClient | undefined;

/**
 * Service-role client, for server code only: it bypasses row level security.
 * Null when the env vars are missing, so local work falls back to data/tools.json.
 */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
