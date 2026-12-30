import Directory from "@/components/Directory";
import { getTools } from "@/lib/getTools";

export default async function Home() {
  const tools = await getTools();
  return (
    <main className="mx-auto max-w-[1440px] px-4">
      <Directory tools={tools} />
    </main>
  );
}
