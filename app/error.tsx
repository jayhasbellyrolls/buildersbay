"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <div role="alert" className="rounded-2xl border border-line bg-card p-8">
        <h1 className="font-display text-3xl font-bold tracking-tight">Something went wrong</h1>
        <p className="mt-3 text-muted">This page hit an unexpected error. Try again, or head back to the directory.</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => retry()} className="rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500">
            Try again
          </button>
          <Link href="/" className="font-semibold text-cobalt hover:underline">Back to the directory</Link>
        </div>
      </div>
    </main>
  );
}
