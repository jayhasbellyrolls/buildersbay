"use client";

import Image from "next/image";
import Link from "next/link";
import posthog, { type CaptureOptions, type Properties } from "posthog-js";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import AlternativesPicker from "@/components/AlternativesPicker";
import { clearDraft, readDraft, writeDraft } from "@/lib/draft";
import { launchTiers, type LaunchTierId } from "@/lib/launchTiers";
import { categories, maxAlternatives, platforms, pricingModels, type Platform } from "@/lib/tools";

const field = "mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 font-normal";
const button =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500 disabled:opacity-60";

function Spinner() {
  return <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

// Only our own messages reach the page. Browser errors such as "Failed to fetch" get the fallback.
const friendly = (e: unknown, fallback: string) => (e instanceof Error && e.name === "Error" && e.message ? e.message : fallback);

type Result = { heading: string; body: string };

// Analytics must never break the form, so skip when PostHog is off and swallow its errors.
function track(event: string, properties?: Properties, options?: CaptureOptions) {
  try {
    if (posthog.__loaded) posthog.capture(event, properties, options);
  } catch {}
}

// Small preview of an image link. Only full https links are loaded, so a half-typed one is ignored.
function Thumbnail({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!/^https:\/\//i.test(src) || !URL.canParse(src)) return null;
  if (failed) return <span className="mt-2 block font-normal text-muted">Couldn’t load that image. Check the link or clear it.</span>;
  return (
    <Image src={src} alt={alt} width={160} height={90} unoptimized onError={() => setFailed(true)} className={`mt-2 rounded-lg border border-line bg-paper ${className}`} />
  );
}

export default function SubmitForm({
  initialUrl,
  initialName,
  initialTier,
  canceled = false,
  claimName,
  initial = {},
}: {
  initialUrl: string;
  initialName: string;
  initialTier?: LaunchTierId;
  canceled?: boolean;
  claimName?: string;
  initial?: {
    tagline?: string;
    description?: string;
    category?: string;
    pricingModel?: string;
    alternativesTo?: string[];
    platforms?: Platform[];
  };
}) {
  // The form as it first opened, used to reset it and to tell whether anything has changed.
  const [pristine] = useState(() => ({
    form: {
      name: initialName,
      url: initialUrl,
      tagline: initial.tagline ?? "",
      description: initial.description ?? "",
      category: initial.category ?? (categories[0] as string),
      pricingModel: initial.pricingModel ?? (pricingModels[0] as string),
      suggestion: "",
      founderEmail: "",
      logoUrl: "",
      screenshotUrl: "",
    },
    alternatives: initial.alternativesTo?.slice(0, maxAlternatives) ?? [],
    platforms: initial.platforms ?? (["Web"] as Platform[]),
    tier: initialTier ?? ("fast-track" as LaunchTierId),
  }));
  const [form, setForm] = useState(pristine.form);
  const [alternatives, setAlternatives] = useState(pristine.alternatives);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>(pristine.platforms);
  const [honeypot, setHoneypot] = useState("");
  const [tier, setTier] = useState<LaunchTierId>(pristine.tier);
  const [queuedUrl, setQueuedUrl] = useState("");
  const [favicon, setFavicon] = useState("");
  const [fetching, setFetching] = useState(false);
  const [sending, setSending] = useState<LaunchTierId | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const resultBox = useRef<HTMLDivElement>(null);
  const changed = useRef(false);
  const submitted = useRef(false);

  const entry = `${initialUrl}|${initialName}`;
  const draftInfo = { entry, entryTier: initialTier ?? "", claim: claimName ?? "" };

  // Restore the draft after hydration (the server can't see sessionStorage).
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      const draft = active ? readDraft() : null;
      if (!draft || draft.claim !== (claimName ?? "")) return;
      // A link that prefills a different tool wins over an older draft.
      if (!canceled && (initialUrl || initialName) && draft.entry !== `${initialUrl}|${initialName}`) return;
      setForm((f) => ({ ...f, ...draft.form }));
      setAlternatives(draft.alternatives);
      setSelectedPlatforms(draft.platforms);
      setQueuedUrl(draft.queuedUrl);
      // Likewise a link asking for a different tier, such as "Get featured here".
      if (canceled || !initialTier || draft.entryTier === initialTier) setTier(draft.tier);
    });
    return () => {
      active = false;
    };
  }, [canceled, claimName, initialName, initialTier, initialUrl]);

  useEffect(() => {
    if (result) return;
    const current = { form, alternatives, platforms: selectedPlatforms, tier };
    // An untouched form must not overwrite a saved draft.
    if (!changed.current && JSON.stringify(current) === JSON.stringify(pristine)) return;
    changed.current = true;
    writeDraft({ ...current, queuedUrl, entry, entryTier: initialTier ?? "", claim: claimName ?? "" });
  }, [form, alternatives, selectedPlatforms, tier, queuedUrl, result, pristine, entry, initialTier, claimName]);

  const reset = useCallback(() => {
    submitted.current = false;
    changed.current = false;
    setForm(pristine.form);
    setAlternatives(pristine.alternatives);
    setSelectedPlatforms(pristine.platforms);
    setTier(pristine.tier);
    setQueuedUrl("");
    setFavicon("");
    setNotice("");
    setError("");
    setResult(null);
  }, [pristine]);

  // Cache Components hides this page instead of unmounting it, so clear an old confirmation on the way out.
  useLayoutEffect(
    () => () => {
      if (submitted.current) reset();
    },
    [reset],
  );

  // Coming back from Stripe can restore this page from the browser cache with the button still disabled.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setSending(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  useEffect(() => {
    if (!result) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultBox.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [result]);

  const bind = (key: keyof typeof form) => ({
    name: key,
    value: form[key],
    className: field,
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function fetchInfo() {
    track("fetch_meta_clicked");
    setFetching(true);
    setNotice("");
    try {
      const res = await fetch(`/api/fetch-meta?url=${encodeURIComponent(form.url)}`);
      // A server error page isn't JSON, so read it as empty and use the fallback message.
      const data = (await res.json().catch(() => ({}))) as {
        title?: string;
        description?: string;
        favicon?: string;
        logoUrl?: string;
        screenshotUrl?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error);
      // Titles usually read "Name | Slogan" in either order; the shortest part is normally the name.
      const parts = (data.title ?? "").split(/\s+[|–—·-]\s+|:\s+/).filter(Boolean);
      const name = [...parts].sort((a, b) => a.length - b.length)[0] ?? "";
      const description = data.description ?? "";
      const slogan = parts.find((p) => p !== name) ?? "";
      const tagline = description && description.length <= 100 ? description : slogan || description.slice(0, 100);
      setForm((f) => ({
        ...f,
        name: name || f.name,
        tagline: tagline || f.tagline,
        description: f.description || description,
        logoUrl: data.logoUrl || f.logoUrl,
        screenshotUrl: data.screenshotUrl || f.screenshotUrl,
      }));
      setFavicon(data.favicon ?? "");
      setNotice(name || tagline ? "Filled in what we found. Check it before you submit." : "No details found on that page.");
    } catch (e) {
      setNotice(friendly(e, "Couldn’t fetch that site. Fill in the details yourself."));
    } finally {
      setFetching(false);
    }
  }

  // Enter in the URL box fetches the details instead of submitting the whole form.
  function onUrlKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (form.url.trim() && !fetching) void fetchInfo();
  }

  function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    void send(tier);
  }

  async function send(chosen: LaunchTierId, fromQueue = false) {
    setError("");
    setSending(chosen);
    try {
      const free = chosen === "standard";
      const isUpgrade = !free && (fromQueue || queuedUrl === form.url);
      // Save before leaving for Stripe, with the tier being paid for.
      if (!free) {
        writeDraft({
          ...draftInfo,
          form,
          alternatives,
          platforms: selectedPlatforms,
          tier: chosen,
          queuedUrl: isUpgrade ? form.url : queuedUrl,
        });
      }
      const res = await fetch(free ? "/api/submit" : "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          alternativesTo: alternatives.join(","),
          platforms: selectedPlatforms.join(","),
          claim: Boolean(claimName),
          tier: chosen,
          referral_code: honeypot,
          ...(isUpgrade && { isUpgrade }),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok) throw new Error(data.error);
      if (!free) {
        if (!data.url) throw new Error();
        // Sent immediately, because the page is about to unload.
        track("checkout_started", { tier: chosen }, { send_instantly: true, transport: "sendBeacon" });
        window.location.assign(data.url);
        return; // Stay disabled while the browser leaves for Stripe.
      }
      // Never confirm, or clear the draft, unless our API said it received the submission.
      if (!data.ok) throw new Error();
      track("free_submit_completed");
      submitted.current = true;
      clearDraft();
      setQueuedUrl(form.url);
      setResult({
        heading: "You’re in the Standard Queue",
        body: `${form.name} is in the standard review queue (estimated 4–8 weeks).`,
      });
      setSending(null);
    } catch (e) {
      setError(friendly(e, "Submission failed. Check your connection and try again."));
      setSending(null);
    }
  }

  if (result) {
    return (
      <div ref={resultBox} role="status" className="mt-8 scroll-mt-24 rounded-2xl border border-cobalt bg-card p-8">
        <h2 className="font-display text-2xl font-bold">{result.heading}</h2>
        <p className="mt-3 break-words text-muted">{result.body}</p>
        <div className="mt-6 border-t border-line pt-6">
          <p className="font-semibold">Want to go live sooner?</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button type="button" disabled={sending !== null} onClick={() => send("fast-track", true)} className={button}>
              {sending === "fast-track" && <Spinner />}
              Skip the Queue for $19
            </button>
            <button
              type="button"
              disabled={sending !== null}
              onClick={() => send("pinned", true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-beacon px-5 py-2.5 font-semibold text-paper hover:brightness-110 disabled:opacity-60"
            >
              {sending === "pinned" && <Spinner />}
              Pin to Top of Homepage for $49 / 30 days
            </button>
          </div>
          {error && <p role="alert" className="mt-3 text-red-400">{error}</p>}
        </div>
        <div className="mt-6 flex flex-wrap gap-6">
          <button type="button" onClick={reset} className="font-semibold text-cobalt hover:underline">Submit another tool</button>
          <Link href="/" className="font-semibold text-cobalt hover:underline">Back to the directory</Link>
        </div>
      </div>
    );
  }

  const amount = launchTiers.find((t) => t.id === tier)!.amount / 100;
  const duplicatePath = error.match(/\/tool\/[a-z0-9-]+/)?.[0];

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5 text-sm font-semibold">
      {claimName && (
        <p className="rounded-xl border border-beacon/50 bg-beacon/10 p-3 text-base text-beacon">Claiming / Boosting {claimName}</p>
      )}
      {canceled && (
        <p role="status" className="rounded-xl border border-line bg-paper p-3 font-normal">
          Payment canceled, so you haven’t been charged. If you already joined the free queue, you’re still in it.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1">Website URL<input {...bind("url")} onKeyDown={onUrlKeyDown} required inputMode="url" placeholder="https://yourtool.com" /></label>
        <button type="button" onClick={fetchInfo} disabled={fetching || !form.url.trim()} aria-busy={fetching} className={button}>
          {fetching && <Spinner />}
          {fetching ? "Fetching…" : "Fetch Info"}
        </button>
      </div>
      <p role="status" className="flex items-center gap-2 text-sm font-normal text-muted">
        {favicon && <Image src={favicon} alt="" width={20} height={20} unoptimized />}
        {notice}
      </p>
      <label className="block">Tool Name<input {...bind("name")} required maxLength={60} /></label>
      <label className="block">Tagline<input {...bind("tagline")} required maxLength={100} /></label>
      <label className="block">Description<textarea {...bind("description")} required rows={4} maxLength={1000} /></label>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="block">Logo URL (optional)<input {...bind("logoUrl")} inputMode="url" maxLength={500} placeholder="https://…" /></label>
          <Thumbnail key={form.logoUrl} src={form.logoUrl} alt="Logo preview" className="size-12 object-contain" />
        </div>
        <div>
          <label className="block">Screenshot URL (optional)<input {...bind("screenshotUrl")} inputMode="url" maxLength={500} placeholder="https://…" /></label>
          <Thumbnail key={form.screenshotUrl} src={form.screenshotUrl} alt="Screenshot preview" className="h-[90px] w-40 object-cover" />
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label>Category<select {...bind("category")}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Pricing Model<select {...bind("pricingModel")}>{pricingModels.map((p) => <option key={p}>{p}</option>)}</select></label>
      </div>
      <AlternativesPicker value={alternatives} onChange={setAlternatives} />
      <label className="block">Suggest an unlisted alternative (optional, for review)<input {...bind("suggestion")} maxLength={80} /></label>
      <fieldset>
        <legend>Platforms</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {platforms.map((p) => (
            <label key={p} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-paper px-3 py-1.5 font-normal has-checked:border-cobalt">
              <input
                type="checkbox"
                className="accent-cobalt"
                checked={selectedPlatforms.includes(p)}
                onChange={(e) => setSelectedPlatforms((all) => (e.target.checked ? [...all, p] : all.filter((x) => x !== p)))}
              />
              {p}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block">Your email<input {...bind("founderEmail")} type="email" required maxLength={254} autoComplete="email" /></label>
      <input type="text" name="referral_code" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      <fieldset>
        <legend className="font-display text-2xl font-bold">Choose your launch</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          {launchTiers.map((t) => (
            <label key={t.id} className="cursor-pointer rounded-2xl border border-line bg-paper p-4 has-checked:border-cobalt has-focus-visible:outline-3 has-focus-visible:outline-cobalt">
              <input type="radio" name="tier" className="accent-cobalt" checked={tier === t.id} onChange={() => setTier(t.id)} />
              <span className="mt-2 block font-display text-lg">{t.name}</span>
              <span className="block text-2xl font-bold">{t.price}</span>
              <span className="mt-2 block text-sm font-normal text-muted">{t.blurb}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="font-normal text-muted">
        By submitting you agree to the <Link href="/terms" className="underline hover:text-ink">terms</Link> and{" "}
        <Link href="/privacy" className="underline hover:text-ink">privacy policy</Link>.
      </p>

      {error && <p role="alert" className="text-red-400">{error}</p>}
      {duplicatePath && <Link href={duplicatePath} className="block text-cobalt underline">Go to the existing listing</Link>}
      <button type="submit" disabled={sending !== null || selectedPlatforms.length === 0} aria-busy={sending !== null} className={button}>
        {sending !== null && <Spinner />}
        {sending !== null ? "Sending…" : tier === "standard" ? "Join the free queue" : `Continue to Stripe Checkout ($${amount}) →`}
      </button>
      {selectedPlatforms.length === 0 && <p className="font-normal text-muted">Choose at least one platform.</p>}
      {tier !== "standard" && <p className="text-xs font-normal text-muted">One-time charge, paid on Stripe’s secure checkout.</p>}
    </form>
  );
}
