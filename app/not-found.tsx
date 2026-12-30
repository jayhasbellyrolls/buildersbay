import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="font-display text-6xl font-bold text-beacon">404</p>
      <h1 className="mt-4 font-display text-2xl font-bold">This page isn’t in the bay</h1>
      <p className="mt-2 text-muted">The link may be wrong, or the listing may have moved.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-500">Browse all tools</Link>
        <Link href="/submit" className="rounded-lg border border-line px-5 py-2.5 font-semibold hover:border-cobalt">Submit your tool</Link>
      </div>
    </main>
  );
}
