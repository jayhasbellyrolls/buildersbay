import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ScreenshotPreview from "@/components/ScreenshotPreview";
import ToolLogo from "@/components/ToolLogo";
import { getTools } from "@/lib/getTools";
import { linkRel, slugify, tools } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

// The whole page depends on the slug, so it opts out of instant-navigation validation.
export const instant = false;

export function generateStaticParams() {
  return tools.map(({ slug }) => ({ slug }));
}

const findTool = async (slug: string) => (await getTools()).find((tool) => tool.slug === slug);

export async function generateMetadata({ params }: PageProps<"/tool/[slug]">): Promise<Metadata> {
  const tool = await findTool((await params).slug);
  if (!tool) return {};
  return {
    title: `${tool.name}: ${tool.tagline} | ${siteConfig.name}`,
    description: tool.description,
    alternates: { canonical: `/tool/${tool.slug}` },
  };
}

export default async function ToolPage({ params }: PageProps<"/tool/[slug]">) {
  const { slug } = await params;
  const tool = await findTool(slug);
  if (!tool) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: tool.name,
    description: tool.description,
    url: tool.url,
    applicationCategory: tool.category,
    ...(tool.platforms.includes("Web") && { operatingSystem: "Web" }),
    ...(tool.platforms.includes("Mac") && { operatingSystem: "macOS" }),
    ...(tool.pricingModel === "Free" && { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }),
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href="/" className="font-semibold text-cobalt hover:underline">← All tools</Link>
      <div className="mt-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center gap-3">
          <ToolLogo name={tool.name} url={tool.url} logoUrl={tool.logoUrl} size={48} />
          <h1 className="font-display text-3xl font-bold tracking-tight">{tool.name}</h1>
        </div>
        <p className="mt-2 text-muted">{tool.tagline}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm font-medium">
          <span className="rounded-md border border-line px-3 py-1">{tool.category}</span>
          <span className="rounded-md bg-beacon px-3 py-1 font-bold text-paper">{tool.pricingModel}</span>
        </div>
        <p className="mt-5">{tool.description}</p>
        {tool.screenshotUrl && (
          <ScreenshotPreview src={tool.screenshotUrl} name={tool.name} host={new URL(tool.url).hostname} />
        )}
        {tool.alternativesTo.length > 0 && (
          <>
            <h2 className="mt-8 font-display text-lg font-bold">Alternatives to</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {tool.alternativesTo.map((alt) => {
                const target = slugify(alt);
                const badge = "inline-block rounded-full border border-line px-3 py-1 text-sm";
                return (
                  <li key={alt}>
                    {target ? (
                      <Link href={`/alternatives/${target}`} className={`${badge} hover:border-cobalt hover:text-cobalt-dark`}>
                        {alt}
                      </Link>
                    ) : (
                      <span className={badge}>{alt}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <a href={tool.url} target="_blank" rel={linkRel(tool)} className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500">
          Visit Website →
        </a>
      </div>
      <aside className="mt-4 rounded-2xl border border-beacon/40 bg-card p-4">
        <Link href={`/submit?${new URLSearchParams({ url: tool.url, name: tool.name, category: tool.category, pricing: tool.pricingModel, claim: "1" })}`} className="font-semibold hover:text-cobalt">
          Is this your product? Claim or boost this listing →
        </Link>
      </aside>
    </main>
  );
}
