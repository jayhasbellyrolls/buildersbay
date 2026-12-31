import type { Metadata } from "next";
import { Suspense } from "react";
import SubmitForm from "@/components/SubmitForm";
import { getTools } from "@/lib/getTools";
import { categories, findListing, pricingModels } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Submit your tool | ${siteConfig.name}`,
  description: "Launch your software free, or skip the queue.",
};

type Search = PageProps<"/submit">["searchParams"];

async function Prefilled({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const param = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const url = param("url");
  const name = param("name");
  const tier = params.tier === "pinned" || params.tier === "fast-track" ? params.tier : undefined;
  const canceled = params.canceled === "1";
  // A claim only counts if it points at a real listing, whose other fields are carried over too.
  const claimed = params.claim === "1" ? findListing(url, name, await getTools()) : undefined;
  return (
    <SubmitForm
      key={`${url}|${name}|${tier}|${canceled}|${claimed?.slug}`}
      initialUrl={url}
      initialName={name}
      initialTier={tier}
      canceled={canceled}
      claimName={claimed?.name}
      initial={{
        tagline: claimed?.tagline,
        description: claimed?.description,
        category: categories.find((c) => c === param("category")) ?? claimed?.category,
        pricingModel: pricingModels.find((p) => p === param("pricing")) ?? claimed?.pricingModel,
        alternativesTo: claimed?.alternativesTo,
        platforms: claimed?.platforms,
      }}
    />
  );
}

export default function SubmitPage({ searchParams }: PageProps<"/submit">) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-display text-4xl font-bold tracking-tight">Submit your tool</h1>
      <Suspense fallback={<p className="mt-8 text-muted">Loading the form…</p>}>
        <Prefilled searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
