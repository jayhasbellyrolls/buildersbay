"use client";

import Link from "next/link";

/** Scrolls to a section already on the homepage without touching the hash, which holds the category filter. */
export default function ScrollLink({ target, children }: { target: string; children: React.ReactNode }) {
  return (
    <Link
      href={`/#${target}`}
      className="hover:text-ink"
      onNavigate={(event) => {
        const section = window.location.pathname === "/" && document.getElementById(target);
        if (!section) return;
        event.preventDefault();
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        section.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      }}
    >
      {children}
    </Link>
  );
}
