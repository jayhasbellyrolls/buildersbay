import { cacheLife } from "next/cache";
import { expirePins, tools } from "@/lib/tools";

/** The catalog with expired pins downgraded. Refreshes hourly, so no redeploy is needed. Server only. */
export async function getTools() {
  "use cache";
  cacheLife("hours");
  return expirePins(tools, Date.now());
}
