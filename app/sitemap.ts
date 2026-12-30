import type { MetadataRoute } from "next";
import { getTools } from "@/lib/getTools";
import { alternativeGroups } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

const base = `https://${siteConfig.domain}`;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Includes approved submissions, so their profile and comparison pages are listed too.
  const tools = await getTools();

  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/submit`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    ...tools.map((tool) => ({ url: `${base}/tool/${tool.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...[...alternativeGroups(tools).keys()].map((slug) => ({
      url: `${base}/alternatives/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
