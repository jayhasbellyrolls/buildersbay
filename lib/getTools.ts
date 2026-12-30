import { cacheLife, cacheTag } from "next/cache";
import { getSupabase, type SubmissionRow } from "@/lib/supabase";
import { expirePins, mergeSubmissions, tools, type Tool } from "@/lib/tools";

export const toolsTag = "tools";

/**
 * The static catalog plus published Supabase submissions, with expired pins downgraded. Server only.
 * Refreshes every 5 minutes (so scheduled listings appear on time) and at once after an admin action.
 */
export async function getTools(): Promise<Tool[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 86400 });
  cacheTag(toolsTag);

  const supabase = getSupabase();
  if (!supabase) return expirePins(tools, Date.now());

  const { data, error } = await supabase
    .from("submissions")
    .select("*")
    .eq("status", "approved")
    .lte("publish_at", new Date().toISOString())
    .order("publish_at", { ascending: true });
  // Throwing keeps the last good cache entry. Falling back would hide every approved listing.
  if (error) throw new Error(`Could not load submissions: ${error.message}`);

  return expirePins(mergeSubmissions(tools, data as SubmissionRow[]), Date.now());
}
