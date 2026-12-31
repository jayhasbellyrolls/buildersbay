"use client";

import Link from "next/link";
import { useState } from "react";

export interface FilterGroup {
  label: string;
  options: readonly string[];
  value: string | null;
  onSelect: (option: string | null) => void;
  /** A page for each option, linked beside its filter button. */
  href?: (option: string) => string;
}

export default function Sidebar({ groups }: { groups: FilterGroup[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="filters"
        onClick={() => setOpen(!open)}
        className="w-full rounded-lg border border-line bg-card px-3 py-2 text-left text-sm font-semibold lg:hidden"
      >
        {open ? "Hide filters" : "Browse filters"}
      </button>
      <nav id="filters" aria-label="Filter tools" className={`${open ? "mt-3 block" : "hidden"} space-y-5 lg:mt-0 lg:block`}>
        {groups.map((group) => (
          <div key={group.label}>
            <h2 className="px-2 text-xs font-bold uppercase tracking-wider text-zinc-300">{group.label}</h2>
            <ul className="mt-1.5 space-y-0.5">
              {group.options.map((option) => {
                const active = group.value === option;
                return (
                  <li key={option} className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => group.onSelect(active ? null : option)}
                      className={`min-w-0 flex-1 rounded-md px-2 py-1 text-left text-sm ${active ? "bg-indigo-500/15 font-semibold text-cobalt-dark" : "text-zinc-300 hover:bg-zinc-900"}`}
                    >
                      {option}
                    </button>
                    {group.href && (
                      <Link href={group.href(option)} className="shrink-0 rounded px-1 text-xs text-muted hover:text-cobalt hover:underline">
                        View all<span className="sr-only"> {option} alternatives</span> →
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
