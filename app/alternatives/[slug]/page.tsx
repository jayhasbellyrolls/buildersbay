import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ToolLogo from "@/components/ToolLogo";
import { getTools } from "@/lib/getTools";
import { alternativeGroups, byPlacement, linkRel, tools } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

// The whole page depends on the slug, so it opts out of instant-navigation validation.
export const instant = false;

export function generateStaticParams() {
  return [...alternativeGroups(tools).keys()].map((slug) => ({ slug }));
}

async function find(slug: string) {
  const all = await getTools();
  const group = alternativeGroups(all).get(slug);
  if (!group) return undefined;
  return {
    name: group.name,
    matches: [...group.tools].sort(byPlacement),
    // The replaced product, when it has a listing of its own.
    original: all.find((tool) => tool.slug === slug),
  };
}

const describe = (name: string, count: number) =>
  `${count} ${count === 1 ? "alternative" : "alternatives"} to ${name} listed on ${siteConfig.name}. Compare what each does and how it is priced.`;

export async function generateMetadata({ params }: PageProps<"/alternatives/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const found = await find(slug);
  if (!found) return {};
  return {
    title: `Best ${found.name} Alternatives — ${siteConfig.name}`,
    description: describe(found.name, found.matches.length),
    alternates: { canonical: `/alternatives/${slug}` },
  };
}

const pill = "rounded-md border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300";

export default async function AlternativesPage({ params }: PageProps<"/alternatives/[slug]">) {
  const { slug } = await params;
  const found = await find(slug);
  if (!found) notFound();
  const { name, matches, original } = found;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Best ${name} Alternatives`,
    numberOfItems: matches.length,
    itemListElement: matches.map((tool, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: tool.name,
      url: `https://${siteConfig.domain}/tool/${tool.slug}`,
    })),
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href="/" className="font-semibold text-cobalt hover:underline">← All tools</Link>
      <h1 className="mt-4 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">Best {name} alternatives</h1>
      <p className="mt-2 text-muted">{describe(name, matches.length)}</p>
      <p className="mt-1 text-sm text-muted">Pinned and paid listings can appear ahead of others.</p>
      {original && (
        <Link href={`/tool/${original.slug}`} className="mt-2 inline-block text-sm font-semibold text-cobalt hover:underline">
          View the {original.name} listing
        </Link>
      )}

      <ul className="mt-6 space-y-3">
        {matches.map((tool) => (
          <li key={tool.id} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 hover:border-indigo-500/50">
            <div className="flex items-start gap-3">
              <ToolLogo name={tool.name} url={tool.url} logoUrl={tool.logoUrl} size={48} />
              <div className="min-w-0 flex-1 break-words">
                <h2 className="font-display text-xl font-bold">
                  <Link href={`/tool/${tool.slug}`} className="hover:text-cobalt-dark">{tool.name}</Link>
                </h2>
                {(tool.tier === "pinned" || tool.tier === "sponsored") && (
                  <p className="text-xs font-semibold text-beacon">★ {tool.editorial ? "Staff pick" : "Featured"}</p>
                )}
                <p className="mt-1 text-sm text-muted">{tool.tagline}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={pill}>{tool.category}</span>
              <span className={pill}>{tool.pricingModel}</span>
              <a
                href={tool.url}
                target="_blank"
                rel={linkRel(tool)}
                aria-label={`Visit ${tool.name} (opens in a new tab)`}
                className="ml-auto rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Visit website
              </a>
            </div>
          </li>
        ))}
      </ul>

      <aside className="mt-4 rounded-2xl border border-beacon/40 bg-zinc-900 p-4">
        <Link href="/submit" className="font-semibold hover:text-cobalt">Built a {name} alternative? Submit your tool</Link>
      </aside>
    </main>
  );
}
