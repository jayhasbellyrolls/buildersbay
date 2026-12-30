import Link from "next/link";
import TapToPause from "@/components/TapToPause";
import { recentlyIndexed } from "@/lib/tools";

export default function LiveTicker() {
  return (
    <div className="flex items-center gap-4 border-b border-zinc-800/80 bg-zinc-900/80 px-4 py-1.5 text-xs text-zinc-300">
      <p className="flex shrink-0 items-center gap-2">
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-emerald-400" />
        Queue Open<span className="hidden sm:inline">· Fast-Track Available</span>
      </p>
      <TapToPause className="ticker min-w-0 flex-1 overflow-hidden whitespace-nowrap">
        <div className="ticker-track flex w-max">
          {/* Two copies make the loop seamless; the second is hidden from screen readers. */}
          {[false, true].map((copy) => (
            <ul key={String(copy)} aria-hidden={copy || undefined} className="flex items-center gap-4 pr-4">
              <li className="text-zinc-400">Featured in directory:</li>
              {recentlyIndexed.map((tool) => (
                <li key={tool.id}>
                  <Link href={`/tool/${tool.slug}`} tabIndex={copy ? -1 : undefined} className="hover:text-ink">
                    {tool.name} <span className="text-zinc-400">({tool.category})</span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </TapToPause>
    </div>
  );
}
