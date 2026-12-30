import type { MetadataRoute } from "next";
import { tools } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

const base = `https://${siteConfig.domain}`;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/submit`, changeFrequency: "monthly", priority: 0.6 },
    ...tools.map((tool) => ({ url: `${base}/tool/${tool.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
