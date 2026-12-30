"use client";

import { useState, type KeyboardEvent } from "react";
import { alternativeOptions, maxAlternatives } from "@/lib/tools";

export default function AlternativesPicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const full = value.length >= maxAlternatives;
  const needle = query.trim().toLowerCase();
  const matches = alternativeOptions.filter((o) => !value.includes(o) && o.toLowerCase().includes(needle)).slice(0, 8);
  const expanded = open && !full;

  function add(option: string) {
    onChange([...value, option]);
    setQuery("");
    setActive(0);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % (matches.length || 1));
    } else if (event.key === "Enter") {
      event.preventDefault(); // Never submit the whole form from this box.
      if (expanded && matches[active]) add(matches[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "Backspace" && !query) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor="alternatives">Alternatives To (up to {maxAlternatives})</label>
      {value.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {value.map((v) => (
            <li key={v}>
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="rounded-full border border-line bg-paper px-3 py-1 font-normal hover:border-cobalt">
                {v} ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="alternatives"
        role="combobox"
        aria-expanded={expanded}
        aria-controls="alternative-options"
        aria-activedescendant={expanded && matches[active] ? `alternative-${active}` : undefined}
        autoComplete="off"
        value={query}
        disabled={full}
        placeholder={full ? "Remove one to add another" : "Search tools, e.g. Notion"}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 font-normal disabled:opacity-60"
      />
      {expanded && (
        <ul id="alternative-options" role="listbox" className="mt-1 max-h-60 overflow-y-auto rounded-xl border border-line bg-paper p-1 font-normal">
          {matches.map((option, i) => (
            <li
              key={option}
              id={`alternative-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(option)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${i === active ? "bg-indigo-500/20" : "hover:bg-zinc-900"}`}
            >
              {option}
            </li>
          ))}
          {matches.length === 0 && <li className="px-3 py-1.5 text-muted">No match. Suggest it below.</li>}
        </ul>
      )}
    </div>
  );
}
