"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import Sidebar from "@/components/Sidebar";
import SponsorRail from "@/components/SponsorRail";
import SubmitButton from "@/components/SubmitButton";
import ToolCard from "@/components/ToolCard";
import { launchTiers } from "@/lib/launchTiers";
import {
  categories,
  platforms,
  popularAlternatives,
  pricingModels,
  type Category,
  type PricingModel,
  type Tool,
} from "@/lib/tools";
import { useUpvotes } from "@/lib/useUpvotes";

const tierRank: Record<Tool["tier"], number> = { pinned: 0, sponsored: 1, "fast-track": 2, standard: 3 };
const pinnedPrice = launchTiers.find((tier) => tier.id === "pinned")!.price;

const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");

// The category filter lives in the URL hash so footer links can set it.
function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function setCategory(value: Category | null) {
  window.history.replaceState(null, "", value ? `#${slug(value)}` : window.location.pathname);
  window.dispatchEvent(new Event("hashchange"));
}

const showFeed = () => document.getElementById("directory")?.scrollIntoView({ block: "start" });

export default function Directory({ tools }: { tools: Tool[] }) {
  const { upvoted, toggle } = useUpvotes();
  const [query, setQuery] = useState("");
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const category = categories.find((c) => `#${slug(c)}` === hash) ?? null;
  const [platform, setPlatform] = useState<string | null>(null);
  const [alternative, setAlternative] = useState<string | null>(null);
  const [pricing, setPricing] = useState<PricingModel | null>(null);

  const pinned = tools.filter((tool) => tool.tier === "pinned");
  const needle = query.trim().toLowerCase();
  const results = tools
    .filter(
      (tool) =>
        (!category || tool.category === category) &&
        (!platform || tool.platforms.some((p) => p === platform)) &&
        (!alternative || tool.alternativesTo.includes(alternative)) &&
        (!pricing || tool.pricingModel === pricing) &&
        [tool.name, tool.tagline, tool.description, ...tool.alternativesTo].join("\n").toLowerCase().includes(needle),
    )
    .sort((a, b) => tierRank[a.tier] - tierRank[b.tier] || b.upvotes - a.upvotes);

  const filtered = Boolean(needle || category || platform || alternative || pricing);
  const reset = () => {
    setQuery("");
    setCategory(null);
    setPlatform(null);
    setAlternative(null);
    setPricing(null);
  };

  const select = (apply: () => void) => {
    apply();
    showFeed();
  };

  return (
    <div className="grid grid-cols-1 gap-6 py-5 lg:grid-cols-[220px_minmax(0,1fr)_260px]">
      <aside className="lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto">
        <Sidebar
          groups={[
            {
              label: "Platforms",
              options: platforms,
              value: platform,
              count: (option) => tools.filter((t) => t.platforms.some((p) => p === option)).length,
              onSelect: (value) => select(() => setPlatform(value)),
            },
            {
              label: "Categories",
              options: categories,
              value: category,
              count: (option) => tools.filter((t) => t.category === option).length,
              onSelect: (value) => select(() => setCategory(value as Category | null)),
            },
            {
              label: "Popular alternatives",
              options: popularAlternatives,
              value: alternative,
              count: (option) => tools.filter((t) => t.alternativesTo.includes(option)).length,
              onSelect: (value) => select(() => setAlternative(value)),
            },
          ]}
        />
      </aside>

      <div className="min-w-0">
        <section className="rounded-2xl border border-zinc-800/90 bg-linear-to-b from-indigo-500/10 to-transparent px-4 py-7 text-center">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
            <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-emerald-400" />
            Accepting new launches for Q1 2027
          </p>
          <h1 className="text-balance font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Get Found by Builders, Search &amp; AI
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted sm:text-base">
            Launch your software with a permanent profile page. Start free, or skip the queue.
          </p>
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              showFeed();
            }}
            className="mx-auto mt-4 max-w-xl"
          >
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, use case or alternative"
              aria-label="Search tools"
              className="w-full rounded-xl border border-zinc-700 bg-paper px-4 py-2.5 text-sm"
            />
            {needle && (
              <button type="submit" className="mt-2 text-xs font-semibold text-cobalt hover:underline">
                {results.length} {results.length === 1 ? "match" : "matches"} · jump to results ↓
              </button>
            )}
          </form>
          <SubmitButton className="mt-4 px-5 py-2.5 text-sm" />
          <p className="mt-4 text-xs text-muted">
            Structured for discovery across <span className="font-semibold text-zinc-300">ChatGPT · Claude · Perplexity · Google</span>
          </p>
        </section>

        <section id="featured" aria-labelledby="featured-heading" className="mt-5 scroll-mt-16">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="featured-heading" className="font-display text-lg font-bold">★ {pinned.every((t) => t.editorial) ? "Staff picks" : "Featured"}</h2>
            <Link href="/submit" className="text-sm font-semibold text-beacon hover:underline">
              Get featured here ({pinnedPrice}) →
            </Link>
          </div>
          <ul className="mt-2 grid gap-3 md:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {pinned.map((tool) => (
              <li key={tool.id}>
                <ToolCard tool={tool} featured upvoted={upvoted.has(tool.id)} onUpvote={toggle} />
              </li>
            ))}
          </ul>
        </section>

        <section id="directory" aria-labelledby="directory-heading" className="mt-6 scroll-mt-16">
          {categories.map((c) => (
            <span key={c} id={slug(c)} className="block scroll-mt-16" />
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="directory-heading" className="font-display text-lg font-bold">{category ?? "All tools"}</h2>
            <div role="group" aria-label="Pricing" className="flex flex-wrap gap-1.5">
              {[null, ...pricingModels].map((option) => (
                <button
                  key={option ?? "All"}
                  type="button"
                  aria-pressed={pricing === option}
                  onClick={() => setPricing(option)}
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${pricing === option ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-muted"}`}
                >
                  {option ?? "All"}
                </button>
              ))}
            </div>
          </div>
          <p role="status" className="mt-1 text-xs text-muted">
            {results.length} {results.length === 1 ? "tool" : "tools"}
            {platform && ` · ${platform}`}
            {alternative && ` · alternatives to ${alternative}`}
            {filtered && (
              <button type="button" onClick={reset} className="ml-2 font-semibold text-cobalt hover:underline">
                Clear filters
              </button>
            )}
          </p>
          {results.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {results.map((tool, index) => (
                <li key={tool.id}>
                  <ToolCard tool={tool} rank={index + 1} upvoted={upvoted.has(tool.id)} onUpvote={toggle} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-card p-6 text-center">
              <p>No tools match these filters.</p>
              <button type="button" onClick={reset} className="mt-3 font-semibold text-cobalt hover:underline">
                Clear search and filters
              </button>
            </div>
          )}
        </section>
      </div>

      <aside className="lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto">
        <SponsorRail tools={tools} />
      </aside>
    </div>
  );
}
