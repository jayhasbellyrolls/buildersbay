import Directory from "@/components/Directory";
import { tools } from "@/lib/tools";

export default function Home() {
  return (
    <main className="mx-auto max-w-[1440px] px-4">
      <Directory tools={tools} />
    </main>
  );
}
