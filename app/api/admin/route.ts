import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { notifyDiscordError } from "@/lib/discord";
import { getTools, toolsTag } from "@/lib/getTools";
import { rateLimit } from "@/lib/rateLimit";
import { getSupabase, type SubmissionRow } from "@/lib/supabase";
import { claimTarget, emailMatchesSite, type ClaimCheck, type Tool } from "@/lib/tools";

const COOKIE = "bb_admin";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 1000; // Supabase returns at most this many rows per request by default.

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** A 500 that also alerts Discord. */
async function serverError(message: string) {
  await notifyDiscordError("Admin API", message);
  return json({ error: message }, 500);
}

const sign = (value: string, secret: string) => createHmac("sha256", secret).update(value).digest("base64url");

/** Constant-time comparison. Hashing first gives both sides the same length. */
const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** The cookie is "<expiry>.<signature>". Changing ADMIN_PASSWORD signs everyone out. */
function isAdmin(request: NextRequest): boolean {
  const secret = process.env.ADMIN_PASSWORD;
  const [expires, signature] = request.cookies.get(COOKIE)?.value.split(".") ?? [];
  if (!secret || !expires || !signature) return false;
  return same(signature, sign(expires, secret)) && Number(expires) > Date.now();
}

const cookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/admin",
} as const;

const readBody = async (request: NextRequest) =>
  ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

export async function POST(request: NextRequest) {
  const body = await readBody(request);

  if (body.action === "logout") {
    const response = json({ ok: true });
    response.cookies.set(COOKIE, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  if (body.action !== "login") return json({ error: "Unknown action." }, 400);

  const limited = rateLimit(request, "admin"); // slows password guessing
  if (limited) return limited;

  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return serverError("ADMIN_PASSWORD is not set on the server.");
  if (typeof body.password !== "string" || !same(body.password, secret)) return json({ error: "Wrong password." }, 401);

  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  const response = json({ ok: true });
  response.cookies.set(COOKIE, `${expires}.${sign(expires, secret)}`, { ...cookieOptions, maxAge: SESSION_SECONDS });
  return response;
}

export async function GET(request: NextRequest) {
  if (!isAdmin(request)) return json({ error: "Sign in first." }, 401);
  const supabase = getSupabase();
  if (!supabase) return serverError("Supabase environment variables are not set.");

  const rows: SubmissionRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("submissions")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) return serverError(`Could not load submissions: ${error.message}`);
    rows.push(...(data as SubmissionRow[]));
    if (data.length < PAGE) break;
  }

  // For each claim: whether the email fits the website, and which live listing it would replace.
  let catalog: Tool[];
  try {
    catalog = await getTools();
  } catch (error) {
    return serverError(`Could not load listings to check claims: ${error instanceof Error ? error.message : error}`);
  }
  const now = Date.now();
  const claims: Record<string, ClaimCheck> = {};
  for (const row of rows) {
    if (!row.is_claim) continue;
    // A claim that is already live has replaced its target, so there is nothing left to preview.
    const live = row.status === "approved" && row.publish_at !== null && Date.parse(row.publish_at) <= now;
    const existing = live ? undefined : claimTarget(row, catalog);
    claims[row.id] = { emailMatches: emailMatchesSite(row.founder_email, existing?.url ?? row.url), existing: existing ?? null };
  }
  return json({ submissions: rows, claims });
}

export async function PATCH(request: NextRequest) {
  if (!isAdmin(request)) return json({ error: "Sign in first." }, 401);
  const supabase = getSupabase();
  if (!supabase) return serverError("Supabase environment variables are not set.");

  const { id, action } = await readBody(request);
  if (typeof id !== "string" || !id) return json({ error: "Missing submission id." }, 400);
  if (action !== "approve" && action !== "publish_now" && action !== "decline") {
    return json({ error: "Unknown action." }, 400);
  }

  const found = await supabase.from("submissions").select("*").eq("id", id).maybeSingle();
  if (found.error) return serverError(found.error.message);
  const row = found.data as SubmissionRow | null;
  if (!row) return json({ error: "That submission no longer exists." }, 404);
  // Approving twice would re-roll a free listing's date.
  if (action === "approve" && row.status === "approved") return json({ error: "Already approved. Refresh the list." }, 409);

  const now = Date.now();
  const iso = (time: number) => new Date(time).toISOString();
  let changes: Partial<SubmissionRow> = { status: "declined" };

  if (action !== "decline") {
    // Free listings wait 4 to 8 weeks unless published by hand.
    const delayed = action === "approve" && row.tier === "standard";
    changes = {
      status: "approved",
      publish_at: iso(delayed ? now + randomInt(28 * DAY_MS, 56 * DAY_MS + 1) : now),
      // Every approval or publish starts a fresh 30-day pin.
      ...(row.tier === "pinned" && { pinned_until: iso(now + 30 * DAY_MS) }),
    };
  }

  // Matching status and tier stops a change if a payment upgraded the row in the meantime.
  const { data, error } = await supabase
    .from("submissions")
    .update(changes)
    .eq("id", id)
    .eq("status", row.status)
    .eq("tier", row.tier)
    .select("*")
    .maybeSingle();
  if (error) return serverError(error.message);
  if (!data) return json({ error: "This submission changed just now. Refresh and try again." }, 409);

  // Public pages update on their next request.
  revalidateTag(toolsTag, { expire: 0 });
  return json({ submission: data as SubmissionRow });
}
