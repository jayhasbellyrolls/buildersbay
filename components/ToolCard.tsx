import Link from "next/link";
import { useState } from "react";
import ToolLogo from "@/components/ToolLogo";
import { linkRel, type Tool } from "@/lib/tools";

interface Props {
  tool: Tool;
  upvoted: boolean;
  onUpvote: (id: string) => void;
  featured?: boolean;
  rank?: number;
}

const pill = "rounded-md border border-zinc-600 px-1.5 py-px text-xs text-zinc-300";

export default function ToolCard({ tool, upvoted, onUpvote, featured = false, rank }: Props) {
  const [popped, setPopped] = useState(false);
  const count = tool.upvotes + (upvoted ? 1 : 0);
  const badge = tool.editorial ? "Staff pick" : "Featured";

  const title = (
    <div className="flex min-w-0 items-center gap-1.5">
      {/* The ::after overlay makes the whole card open the profile page. */}
      <h3 className="truncate font-display font-bold">
        <Link href={`/tool/${tool.slug}`} className="after:absolute after:inset-0">
          {tool.name}
        </Link>
      </h3>
      <a
        href={tool.url}
        target="_blank"
        rel={linkRel(tool)}
        aria-label={`Visit ${tool.name} (opens in a new tab)`}
        className="relative z-10 shrink-0 rounded px-0.5 text-muted hover:text-ink"
      >
        ↗
      </a>
    </div>
  );

  const vote = (
    <button
      type="button"
      aria-pressed={upvoted}
      aria-label={`Upvote ${tool.name}`}
      onClick={() => {
        setPopped(!upvoted);
        onUpvote(tool.id);
      }}
      onAnimationEnd={(e) => e.target === e.currentTarget && setPopped(false)}
      className={`relative z-10 flex size-11 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border text-xs font-bold tabular-nums transition-all duration-200 active:scale-90 ${popped ? "vote-pop" : ""} ${upvoted ? "border-indigo-400 bg-indigo-500/25 text-cobalt-dark shadow-[0_0_16px_-2px] shadow-indigo-500/70" : "border-zinc-700/70 bg-paper hover:border-cobalt"}`}
    >
      <span aria-hidden="true">▲</span>
      <span key={count} className="vote-count">{count}</span>
    </button>
  );

  if (featured) {
    return (
      <article className="relative flex h-full flex-col gap-2 rounded-xl border border-beacon/40 bg-zinc-900/70 p-3 shadow-[0_0_24px_-10px] shadow-beacon/40 transition-all duration-200 hover:-translate-y-0.5 hover:border-beacon/70">
        <div className="flex items-center gap-2.5">
          <ToolLogo name={tool.name} url={tool.url} logoUrl={tool.logoUrl} />
          <div className="min-w-0">
            {title}
            <p className="text-xs font-semibold text-beacon">★ {badge}</p>
          </div>
        </div>
        <p className="line-clamp-2 flex-1 text-sm text-muted">{tool.tagline}</p>
        <div className="flex items-end justify-between gap-2">
          <span className={pill}>{tool.pricingModel}</span>
          {vote}
        </div>
      </article>
    );
  }

  return (
    <article className="relative flex items-center gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-500/50">
      <span className="hidden w-6 shrink-0 text-right text-xs tabular-nums text-muted sm:block">{rank}</span>
      <ToolLogo name={tool.name} url={tool.url} logoUrl={tool.logoUrl} />
      <div className="min-w-0 flex-1">
        {title}
        <p className="truncate text-sm text-muted">{tool.tagline}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className={pill}>{tool.category}</span>
          <span className={pill}>{tool.pricingModel}</span>
          {tool.alternativesTo.length > 0 && (
            <span className="max-w-full truncate rounded-full bg-indigo-500/10 px-2 py-px text-xs text-cobalt-dark">
              Alternative to {tool.alternativesTo.join(", ")}
            </span>
          )}
        </div>
      </div>
      {vote}
    </article>
  );
}
