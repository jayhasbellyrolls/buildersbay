"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SubmissionRow, SubmissionStatus } from "@/lib/supabase";
import type { ClaimCheck } from "@/lib/tools";

type Action = "approve" | "publish_now" | "decline";

const tabs: [SubmissionStatus, string][] = [
  ["pending", "Pending"],
  ["approved", "Approved / Scheduled"],
  ["declined", "Declined"],
];

const tierBadges: Record<SubmissionRow["tier"], [string, string]> = {
  standard: ["FREE", "bg-zinc-800 text-zinc-300"],
  "fast-track": ["$19 FAST-TRACK", "bg-indigo-500/20 text-indigo-300"],
  pinned: ["$49 PINNED", "bg-amber-400/20 text-amber-300"],
};

async function api(method: string, body?: object) {
  try {
    const response = await fetch("/api/admin", {
      method,
      headers: body && { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const data = await response.json();
    return { status: response.status, ok: response.ok, data, error: String(data.error ?? "Request failed.") };
  } catch {
    return { status: 0, ok: false, data: null, error: "Couldn’t reach the server. Try again." };
  }
}

const date = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function AdminPage() {
  const [view, setView] = useState<"loading" | "login" | "ready">("loading");
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [claims, setClaims] = useState<Record<string, ClaimCheck>>({});
  const [tab, setTab] = useState<SubmissionStatus>("pending");
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");

  function show(result: Awaited<ReturnType<typeof api>>) {
    if (result.status === 401) return setView("login");
    setView("ready");
    setNow(Date.now());
    if (!result.ok) return setError(result.error);
    setError("");
    setRows(result.data.submissions);
    setClaims(result.data.claims ?? {});
  }

  const refresh = () => api("GET").then(show);

  useEffect(() => {
    api("GET").then(show);
  }, []);

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy("login");
    const result = await api("POST", { action: "login", password });
    if (result.ok) {
      setPassword("");
      await refresh();
    } else setError(result.error);
    setBusy("");
  }

  async function logout() {
    const result = await api("POST", { action: "logout" });
    if (!result.ok) return setError(result.error);
    setRows([]);
    setError("");
    setView("login");
  }

  async function act(row: SubmissionRow, action: Action) {
    const refund = row.tier === "standard" ? "" : " They paid, so refund them in Stripe.";
    if (action === "decline" && !window.confirm(`Decline ${row.name}?${refund}`)) return;
    const unmatched = claims[row.id] && !claims[row.id].emailMatches;
    if (action !== "decline" && unmatched && !window.confirm(`${row.founder_email} does not match the website’s domain. Have you verified they own ${row.name}?`)) return;
    setBusy(row.id);
    setError("");
    const result = await api("PATCH", { id: row.id, action });
    if (result.status === 401) setView("login");
    else if (result.ok) {
      setNow(Date.now());
      setRows((list) => list.map((r) => (r.id === row.id ? result.data.submission : r)));
    } else {
      await refresh();
      setError(result.error);
    }
    setBusy("");
  }

  const alert = error && (
    <p role="alert" className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-sm text-red-300">
      {error}
    </p>
  );

  if (view !== "ready") {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-sm flex-col justify-center px-4">
        <meta name="robots" content="noindex, nofollow" />
        {view === "loading" ? (
          <p className="text-center text-zinc-400">Loading…</p>
        ) : (
          <form onSubmit={login} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <h1 className="font-display text-2xl font-bold">Admin sign in</h1>
            <label className="block text-sm text-zinc-400">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50"
              />
            </label>
            {alert}
            <button disabled={busy === "login"} className="w-full rounded-lg bg-zinc-50 py-2 font-semibold text-zinc-950 disabled:opacity-50">
              {busy === "login" ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </main>
    );
  }

  const visible = rows.filter((r) => r.status === tab);

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <meta name="robots" content="noindex, nofollow" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-3xl font-bold">Submissions</h1>
        <button onClick={refresh} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900">Refresh</button>
        <button onClick={logout} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900">Sign out</button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === id ? "bg-zinc-50 text-zinc-950" : "text-zinc-400 hover:bg-zinc-900"}`}
          >
            {label} ({rows.filter((r) => r.status === id).length})
          </button>
        ))}
      </div>

      {alert}
      {visible.length === 0 && <p className="py-12 text-center text-zinc-500">No {tab} submissions.</p>}

      <ul className="space-y-4">
        {visible.map((row) => (
          <Card key={row.id} row={row} claim={claims[row.id]} now={now} disabled={Boolean(busy)} act={act} />
        ))}
      </ul>
    </main>
  );
}

function ClaimReview({ claim, live }: { claim: ClaimCheck; live: boolean }) {
  const { emailMatches, existing } = claim;
  return (
    <div className={`mt-3 rounded-xl border p-3 text-sm ${emailMatches ? "border-zinc-700" : "border-red-700 bg-red-950/40"}`}>
      <p className={emailMatches ? "text-zinc-300" : "font-bold text-red-300"}>
        {emailMatches
          ? "Email domain matches the website. The address itself is not verified."
          : "⚠ Email domain does not match the website. Verify ownership before accepting."}
      </p>
      {!live && !existing && <p className="mt-1 text-amber-300">No live listing matches, so this would publish as a new one.</p>}
      {existing && (
        <div className="mt-2 break-words border-t border-zinc-800 pt-2 text-zinc-400">
          <p className="text-xs font-bold uppercase text-zinc-500">Would replace this live listing</p>
          <div className="mt-1 flex gap-3">
            {existing.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={existing.logoUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-lg bg-zinc-950 object-contain" />
            )}
            <div className="min-w-0">
              <a href={`/tool/${existing.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-300 hover:underline">{existing.name}</a>
              <p>{existing.url}</p>
              <p className="text-zinc-300">{existing.tagline}</p>
              <p>{existing.description}</p>
              <p>
                {existing.category} · {existing.pricingModel} · {existing.editorial ? "editorial" : existing.tier}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ row, claim, now, disabled, act }: { row: SubmissionRow; claim?: ClaimCheck; now: number; disabled: boolean; act: (row: SubmissionRow, action: Action) => void }) {
  const [badge, badgeColor] = tierBadges[row.tier];
  const scheduled = row.status === "approved" && row.publish_at !== null && Date.parse(row.publish_at) > now;
  const alternatives = row.alternatives_to ?? [];

  return (
    <li className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
      <div className="flex gap-4">
        {row.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.logo_url} alt={`${row.name} logo`} referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-xl bg-zinc-950 object-contain" />
        ) : (
          <div aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-2xl font-bold text-zinc-500">
            {row.name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1 break-words">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-bold">{row.name}</h2>
            <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${badgeColor}`}>{badge}</span>
            {row.is_claim && <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-xs font-bold text-sky-300">Claim of existing tool</span>}
          </div>
          <a href={row.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-indigo-300 hover:underline">{row.url}</a>
          <p className="text-sm text-zinc-400">
            <a href={`mailto:${row.founder_email}`} className="hover:underline">{row.founder_email}</a>
          </p>
        </div>
      </div>

      {claim && <ClaimReview claim={claim} live={row.status === "approved" && !scheduled} />}

      <p className="mt-3 break-words font-medium">{row.tagline}</p>
      <details className="mt-1 text-sm text-zinc-400">
        <summary className="cursor-pointer">Description</summary>
        <p className="mt-1 break-words">{row.description}</p>
      </details>

      {row.screenshot_url && (
        <a href={row.screenshot_url} target="_blank" rel="noopener noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={row.screenshot_url} alt={`${row.name} screenshot`} referrerPolicy="no-referrer" className="mt-3 max-h-64 w-full rounded-xl border border-zinc-800 bg-zinc-950 object-contain" />
        </a>
      )}

      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm [&_dt]:inline [&_dt]:text-zinc-500 [&_dd]:inline">
        <div><dt>Category </dt><dd>{row.category}</dd></div>
        <div><dt>Pricing </dt><dd>{row.pricing_model}</dd></div>
        <div><dt>Submitted </dt><dd>{date(row.created_at)}</dd></div>
        {row.status === "approved" && row.publish_at && (
          <div><dt>{scheduled ? "Scheduled for " : "Published "}</dt><dd>{date(row.publish_at)}</dd></div>
        )}
      </dl>

      {alternatives.length > 0 && (
        <ul aria-label="Alternative to" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <li className="text-zinc-500">Alternative to</li>
          {alternatives.map((name) => (
            <li key={name} className="rounded-full border border-zinc-700 px-2 py-0.5">{name}</li>
          ))}
        </ul>
      )}

      {row.status === "pending" && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button disabled={disabled} onClick={() => act(row, "approve")} className="rounded-lg bg-emerald-500 py-2.5 font-bold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50">Accept</button>
          <button disabled={disabled} onClick={() => act(row, "decline")} className="rounded-lg bg-red-600 py-2.5 font-bold text-white hover:bg-red-500 disabled:opacity-50">Decline</button>
        </div>
      )}
      {scheduled && (
        <button disabled={disabled} onClick={() => act(row, "publish_now")} className="mt-4 w-full rounded-lg border border-emerald-700 py-2 font-semibold text-emerald-300 hover:bg-emerald-950 disabled:opacity-50">
          Publish Now
        </button>
      )}
    </li>
  );
}
