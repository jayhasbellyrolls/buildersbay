import Link from "next/link";

export default function SubmitButton({ className = "" }: { className?: string }) {
  return (
    <Link href="/submit" className={`inline-flex items-center justify-center rounded-lg bg-ink font-semibold text-paper hover:bg-zinc-300 ${className}`}>
      Submit Your Tool →
    </Link>
  );
}
