import type { Metadata } from "next";
import { Suspense } from "react";
import SubmitForm from "@/components/SubmitForm";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Submit your tool | ${siteConfig.name}`,
  description: "Launch your software free, or skip the queue.",
};

type Search = PageProps<"/submit">["searchParams"];

async function Prefilled({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const url = typeof params.url === "string" ? params.url : "";
  const name = typeof params.name === "string" ? params.name : "";
  return <SubmitForm key={`${url}|${name}`} initialUrl={url} initialName={name} />;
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
