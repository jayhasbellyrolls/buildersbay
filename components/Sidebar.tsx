"use client";

import { useState } from "react";

export interface FilterGroup {
  label: string;
  options: readonly string[];
  value: string | null;
  count: (option: string) => number;
  onSelect: (option: string | null) => void;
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
            <h2 className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted">{group.label}</h2>
            <ul className="mt-1.5 space-y-0.5">
              {group.options.map((option) => {
                const active = group.value === option;
                return (
                  <li key={option}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => group.onSelect(active ? null : option)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm ${active ? "bg-indigo-500/15 font-semibold text-cobalt-dark" : "text-zinc-300 hover:bg-zinc-900"}`}
                    >
                      {option}
                      <span className="text-xs tabular-nums text-muted">{group.count(option)}</span>
                    </button>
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
