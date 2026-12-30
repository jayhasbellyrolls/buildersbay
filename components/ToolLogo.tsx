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

export default function ToolLogo({ name, url, size = 44 }: { name: string; url: string; size?: number }) {
  const domain = hostname(url);
  const [failed, setFailed] = useState("");
  const monogram = !domain || /(^|\.)example\.com$/.test(domain) || failed === domain;

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-zinc-700/60 font-display font-bold ${monogram ? "bg-linear-to-br from-indigo-500 to-violet-900" : "bg-zinc-800/80 p-1.5"}`}
    >
      {monogram ? (
        name.charAt(0).toUpperCase()
      ) : (
        <Image
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`}
          alt=""
          width={size - 14}
          height={size - 14}
          unoptimized
          className="rounded-md"
          onError={() => setFailed(domain)}
          // Google answers unknown domains with a 16px globe that still loads.
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 16) setFailed(domain);
          }}
        />
      )}
    </span>
  );
}
