"use client";

import posthog from "posthog-js";
import { useEffect } from "react";

export default function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key || posthog.__loaded) return;
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      // Also count client-side navigations, not only the first page load.
      capture_pageview: "history_change",
    });
  }, []);

  return <>{children}</>;
}
