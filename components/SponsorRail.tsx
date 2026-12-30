import Link from "next/link";
import ToolLogo from "@/components/ToolLogo";
import { launchTiers } from "@/lib/launchTiers";
import type { Tool } from "@/lib/tools";

const pinnedTier = launchTiers.find((tier) => tier.id === "pinned")!;

export default function SponsorRail({ tools }: { tools: Tool[] }) {
  // Sponsored listings first, then pinned ones, so the rail repeats the Featured row as little as possible.
  const sponsors = [
    ...tools.filter((tool) => tool.tier === "sponsored"),
    ...tools.filter((tool) => tool.tier === "pinned"),
  ].slice(0, 4);
  const top = [...tools].filter((tool) => tool.upvotes > 0).sort((a, b) => b.upvotes - a.upvotes).slice(0, 6);

  return (
    <div className="space-y-5">
      <section aria-labelledby="sponsored-heading">
        <h2 id="sponsored-heading" className="text-[11px] font-bold uppercase tracking-wider text-muted">{sponsors.every((t) => t.editorial) ? "Worth a look" : "Sponsored spots"}</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {sponsors.map((tool) => (
            <li key={tool.id}>
              <Link href={`/tool/${tool.slug}`} className="flex h-full items-center gap-2.5 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-2.5 hover:border-zinc-700">
                <ToolLogo name={tool.name} url={tool.url} size={36} />
                <span className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-beacon">
                    {tool.editorial ? "Staff pick" : "Sponsored"}
                  </span>
                  <span className="block truncate text-sm font-semibold">{tool.name}</span>
                  <span className="block truncate text-xs text-muted">{tool.tagline}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/submit" className="mt-2 block rounded-xl border border-dashed border-beacon/50 bg-beacon/10 p-3 hover:border-beacon">
          <span className="block text-sm font-bold text-beacon">Advertise / Pin your tool here →</span>
          <span className="mt-0.5 block text-xs text-muted">{pinnedTier.price}</span>
        </Link>
      </section>

      {top.length > 0 && (
      <section aria-labelledby="fame-heading" className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-3">
        <h2 id="fame-heading" className="text-[11px] font-bold uppercase tracking-wider text-muted">Hall of fame</h2>
        <ol className="mt-2 space-y-1">
          {top.map((tool, index) => (
            <li key={tool.id}>
              <Link href={`/tool/${tool.slug}`} className="flex items-center gap-2 rounded-md py-0.5 text-sm hover:text-cobalt-dark">
                <span className="w-4 text-xs tabular-nums text-muted">{index + 1}</span>
                <ToolLogo name={tool.name} url={tool.url} size={28} />
                <span className="min-w-0 flex-1 truncate">{tool.name}</span>
                <span className="text-xs tabular-nums text-muted">▲ {tool.upvotes}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      )}
    </div>
  );
}
