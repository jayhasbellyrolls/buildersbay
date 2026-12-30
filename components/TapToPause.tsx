"use client";

import { useRef, useState, type ReactNode } from "react";

/** On touch screens, the first tap pauses the ticker; then tap a tool to open it, or elsewhere to resume. */
export default function TapToPause({ className, children }: { className: string; children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const touch = useRef(false);

  return (
    <div
      className={className}
      data-paused={paused || undefined}
      onPointerDown={(event) => {
        touch.current = event.pointerType !== "mouse";
      }}
      onClickCapture={(event) => {
        if (!touch.current) return;
        touch.current = false;
        const onLink = Boolean((event.target as Element).closest("a"));
        if (onLink && !paused) {
          event.preventDefault();
          event.stopPropagation();
        }
        setPaused(!paused);
      }}
    >
      {children}
    </div>
  );
}
