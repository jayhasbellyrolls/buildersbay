"use client";

import Image from "next/image";
import { useState } from "react";

/** A framed preview of a listing's screenshot. Renders nothing if the image can't be loaded. */
export default function ScreenshotPreview({ src, name, host }: { src: string; name: string; host: string }) {
  const [broken, setBroken] = useState("");
  if (broken === src) return null;

  return (
    <figure className="mt-5 overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-950 shadow-[0_0_32px_-12px] shadow-indigo-500/40">
      <figcaption className="truncate border-b border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-muted">{host}</figcaption>
      <Image
        src={src}
        alt={`Preview of ${name}`}
        width={1200}
        height={630}
        unoptimized
        referrerPolicy="no-referrer"
        className="h-auto max-h-[28rem] w-full object-contain"
        onError={() => setBroken(src)}
      />
    </figure>
  );
}
