import { lookup } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { rateLimit } from "@/lib/rateLimit";

const MAX_BYTES = 1_000_000;
// Tags are only searched in the start of the page, and every pattern below is bounded, so hostile HTML can't tie up the CPU.
const MAX_PARSE = 65536;

// This route fetches user-supplied URLs, so it must never reach private or internal addresses.
const blocked = new BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) blocked.addSubnet(ip, bits, "ipv4");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const sixToFour = new BlockList();
sixToFour.addSubnet("2002::", 16, "ipv6");

function isPublic(ip: string) {
  return isIP(ip) === 4 ? !blocked.check(ip, "ipv4") : globalV6.check(ip, "ipv6") && !sixToFour.check(ip, "ipv6");
}

// Checking inside the connection's own DNS lookup also defeats DNS rebinding.
const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    if (!addresses.length || !addresses.every((a) => isPublic(a.address))) return callback(new Error("blocked address"), "");
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

function get(url: URL, signal: AbortSignal) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || (isIP(host) && !isPublic(host))) {
    return Promise.reject(new Error("blocked address"));
  }
  return new Promise<IncomingMessage>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const headers = {
      "User-Agent": "BuildersBayBot/1.0 (+https://buildersbay.org)",
      Accept: "text/html",
      "Accept-Encoding": "identity",
    };
    client.get(url, { headers, lookup: safeLookup, signal }, resolve).on("error", reject);
  });
}

async function fetchHtml(start: URL) {
  const signal = AbortSignal.timeout(8000);
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await get(url, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    const type = res.headers["content-type"] ?? "";
    if (status !== 200 || !type.includes("html")) {
      res.destroy();
      throw new Error("unreadable page");
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      if ((size += chunk.length) >= MAX_BYTES) break;
    }
    const charset = /charset=([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder();
    }
    return { html: decoder.decode(Buffer.concat(chunks)), url };
  }
  throw new Error("too many redirects");
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—" };

function clean(text = "") {
  return text
    .replace(/&(#x?[\da-f]+|\w+);/gi, (match, code: string) => {
      if (code[0] !== "#") return entities[code.toLowerCase()] ?? match;
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n <= 0x10ffff ? String.fromCodePoint(n) : match;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function attributes(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}

export async function GET(request: Request) {
  const limited = rateLimit(request, "fetch-meta");
  if (limited) return limited;

  const input = new URL(request.url).searchParams.get("url")?.trim();
  if (!input) return Response.json({ error: "Enter a website URL first." }, { status: 400 });

  let target: URL;
  try {
    target = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return Response.json({ error: "That doesn’t look like a valid URL." }, { status: 400 });
  }

  try {
    const { html: page, url } = await fetchHtml(target);
    const html = page.slice(0, MAX_PARSE);
    const tags = (name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]{1,1000}>`, "gi"))].map((m) => attributes(m[0]));
    const metas = tags("meta");
    const meta = (key: string) => clean(metas.find((a) => (a.name ?? a.property)?.toLowerCase() === key)?.content);
    const icon = tags("link").find((a) => a.rel?.toLowerCase().split(/\s+/).includes("icon"))?.href;
    let favicon = new URL("/favicon.ico", url).href;
    try {
      const resolved = new URL(clean(icon) || favicon, url);
      if (/^https?:$/.test(resolved.protocol)) favicon = resolved.href;
    } catch {
      // keep the default
    }
    // Only https links pass submission validation. An empty value must not resolve to the page itself.
    const httpsUrl = (value: string) => {
      const resolved = value && URL.canParse(value, url) ? new URL(value, url) : null;
      return resolved?.protocol === "https:" && resolved.href.length <= 500 ? resolved.href : "";
    };
    return Response.json({
      title: clean(/<title[^>]{0,1000}>([^<]{0,1000})<\/title>/i.exec(html)?.[1]),
      description: meta("description") || meta("og:description"),
      favicon,
      logoUrl: httpsUrl(favicon),
      screenshotUrl: httpsUrl(meta("og:image")),
    });
  } catch {
    return Response.json(
      { error: "We couldn’t read that site (it may block automated requests). Fill in the details yourself." },
      { status: 422 },
    );
  }
}
