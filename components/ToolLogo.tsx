"use client";

import Image from "next/image";
import { useState } from "react";

function hostname(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
  } catch {
    return "";
  }
}

/** The listing's own logo, then Google's favicon for its domain, then its initial. */
export default function ToolLogo({ name, url, logoUrl, size = 44 }: { name: string; url: string; logoUrl?: string; size?: number }) {
  const domain = hostname(url);
  const favicon =
    domain && !/(^|\.)example\.com$/.test(domain)
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`
      : "";
  const [failed, setFailed] = useState<string[]>([]);
  const src = [logoUrl, favicon].find((s) => s && !failed.includes(s));
  const fail = (broken: string) => setFailed((all) => (all.includes(broken) ? all : [...all, broken]));

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-zinc-700/60 font-display font-bold ${src ? "bg-zinc-800/80 p-1.5" : "bg-linear-to-br from-indigo-500 to-violet-900"}`}
    >
      {src ? (
        <Image
          key={src}
          src={src}
          alt=""
          width={size - 14}
          height={size - 14}
          unoptimized
          referrerPolicy="no-referrer"
          className="size-full rounded-md object-contain"
          onError={() => fail(src)}
          // Google answers unknown domains with a 16px globe that still loads.
          onLoad={(e) => {
            if (src === favicon && e.currentTarget.naturalWidth <= 16) fail(src);
          }}
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
