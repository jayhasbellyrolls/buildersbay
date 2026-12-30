#!/usr/bin/env python3
"""Find fresh indie software launches and their public contact emails.

Usage:  python scripts/scrape_tools.py [--limit 15]

Sources: Hacker News (Algolia API) and the Product Hunt feed. Standard library only.
Appends to scripts/leads.csv and scripts/new_listings.json (review entries, then
paste them into "listings" in data/tools.json).
"""
import argparse, csv, gzip, html, json, re, time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

HN_API = "https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=50"
PH_FEED = "https://www.producthunt.com/feed"
AGENT = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

SCRIPTS = Path(__file__).resolve().parent
TOOLS_JSON = SCRIPTS.parent / "data" / "tools.json"
LEADS = SCRIPTS / "leads.csv"
NEW_LISTINGS = SCRIPTS / "new_listings.json"
FIELDS = ["name", "url", "tagline", "email", "prefilled_link", "status"]

SKIP = ("github.com", "youtube.com", "youtu.be", "x.com", "twitter.com", "medium.com",
        "substack.com", "apple.com", "play.google.com", "producthunt.com", "ycombinator.com")
# Shared hosts: an address at the host itself belongs to the platform, not the founder.
PLATFORMS = ("vercel.app", "netlify.app", "github.io", "pages.dev", "web.app",
             "onrender.com", "fly.dev", "herokuapp.com", "gumroad.com")
FREE_MAIL = ("gmail.com", "outlook.com", "hotmail.com", "proton.me", "protonmail.com",
             "icloud.com", "yahoo.com", "hey.com", "fastmail.com")
JUNK_MAIL = ("example.com", "example.org", "sentry.io", "domain.com", "yourdomain.com",
             "email.com", "company.com", "wixpress.com")
# Addresses that are not meant for this kind of message.
BAD_LOCAL = ("noreply", "no-reply", "donotreply", "abuse", "dmca", "security", "privacy",
             "legal", "dpo", "gdpr", "compliance", "postmaster", "you", "your", "name", "user")
ASSET_ENDINGS = (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif", ".ico",
                 ".css", ".js")
EMAIL_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
# First match wins; anything else becomes Productivity.
CATEGORIES = {"AI Tools": r"\b(ai|gpt|llm)\b", "Developer Tools": r"developer|\bapi\b|code|database|hosting",
              "Marketing": r"market|seo|email|analytics|social", "Finance": r"financ|invoic|payment|account|budget",
              "Design": r"design|image|video|photo"}


def fetch(url):
    """Return (final_url, text)."""
    request = Request(url, headers={"User-Agent": AGENT, "Accept-Language": "en-US,en;q=0.9",
                                    "Accept": "text/html,application/json,application/xml;q=0.9,*/*;q=0.8"})
    with urlopen(request, timeout=10) as res:
        raw = res.read(2_000_000)
        if res.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        charset = res.headers.get_content_charset() or "utf-8"
        try:
            return res.geturl(), raw.decode(charset, "replace")
        except LookupError:  # unknown charset name
            return res.geturl(), raw.decode("utf-8", "replace")


def host_of(url):
    if "://" not in url:
        url = "https://" + url
    return (urlparse(url).hostname or "").removeprefix("www.")


def matches(host, domains):
    return any(host == d or host.endswith("." + d) for d in domains)


def clean(text):
    return " ".join(html.unescape(text or "").split())


def hn_launches():
    hits = json.loads(fetch(HN_API)[1]).get("hits", [])
    for hit in hits:
        if not hit.get("url"):
            continue
        title = re.sub(r"^Show HN:\s*", "", clean(hit.get("title")), flags=re.I)
        parts = re.split(r"\s+[\u2013\u2014-]\s+|:\s+|,\s+", title, maxsplit=1)
        yield {"url": hit["url"], "name": parts[0], "hint": parts[-1]}


def ph_launches():
    """Product Hunt entries link to a redirect; follow it to the product's own site."""
    atom = "{http://www.w3.org/2005/Atom}"
    root = ET.fromstring(fetch(PH_FEED)[1].encode("utf-8"))
    blocked = 0
    for entry in root.findall(f"{atom}entry") or root.findall(".//item"):
        name = clean(entry.findtext(f"{atom}title") or entry.findtext("title"))
        body = html.unescape(entry.findtext(f"{atom}content") or entry.findtext("description") or "")
        link = re.search(r'href="(https://www\.producthunt\.com/r/[^"]+)"', body)
        if not link:
            continue
        try:
            url = fetch(link.group(1))[0]
        except Exception as error:
            # An error after the redirect still tells us where the product lives.
            url = getattr(error, "url", "") or ""
        if not url or matches(host_of(url), ("producthunt.com",)):
            blocked += 1
            continue
        hint = clean(re.sub(r"<[^>]+>", " ", body.split("</p>")[0]))
        yield {"url": url, "name": name, "hint": hint}
    if blocked:
        print(f"Product Hunt: {blocked} links could not be followed")


def known_hosts():
    hosts = set()
    if TOOLS_JSON.exists():
        data = json.loads(TOOLS_JSON.read_text(encoding="utf-8-sig"))
        for group in data.get("groups", {}).values():
            hosts.update(host_of(row[1]) for row in group)
        hosts.update(host_of(item.get("url", "")) for item in data.get("listings", []))
    hosts.update(host_of(row["url"]) for row in read_leads())
    return hosts - {""}


def read_leads():
    if not LEADS.exists():
        return []
    with open(LEADS, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames and reader.fieldnames != FIELDS:
            raise SystemExit(f"{LEADS} has different columns. Rename it and run again.")
        return list(reader)


def meta_tags(page):
    tags = {}
    for tag in re.findall(r"<meta\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>", page, re.I):
        attrs = {k.lower(): a or b for k, a, b in
                 re.findall(r"([\w:-]+)\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", tag)}
        key = (attrs.get("name") or attrs.get("property") or "").lower()
        if key and attrs.get("content"):
            tags.setdefault(key, clean(attrs["content"]))
    return tags


def pick_name(tags, title, hint_name, host):
    if tags.get("og:site_name"):
        return tags["og:site_name"]
    if hint_name and len(hint_name.split()) <= 4 and not re.match(r"(I|A|An|My|We)\b", hint_name):
        return hint_name
    label = re.sub(r"[^a-z0-9]", "", host.split(".")[0])
    for part in re.split(r"\s+[|\u2013\u2014\u00b7-]\s+|:\s+", title):
        if re.sub(r"[^a-z0-9]", "", part.lower()) == label:
            return part
    return host.split(".")[0].replace("-", " ").title()


def find_emails(page, host):
    """Only addresses on the product's own domain or a free mail provider."""
    found = []
    for email in EMAIL_RE.findall(html.unescape(page).replace("%40", "@")):
        email = email.lower().rstrip(".")
        local, domain = email.split("@")
        own = (domain not in PLATFORMS and "." in domain
               and (host == domain or host.endswith("." + domain) or domain.endswith("." + host)))
        if (email.endswith(ASSET_ENDINGS) or matches(domain, JUNK_MAIL) or local in BAD_LOCAL
                or local.startswith(("noreply", "no-reply")) or not (own or domain in FREE_MAIL)):
            continue
        if email not in found:
            found.append(email)
    preferred = ("founder", "hello", "hi", "hey", "contact", "team", "info")
    found.sort(key=lambda e: preferred.index(e.split("@")[0]) if e.split("@")[0] in preferred else len(preferred))
    return found


def inspect(launch):
    """Fetch a product's homepage and return its details."""
    parsed = urlparse(launch["url"])
    final, page = fetch(f"{parsed.scheme}://{parsed.netloc}/")
    host = host_of(final)
    url = f"{urlparse(final).scheme}://{urlparse(final).netloc}"
    tags = meta_tags(page)
    match = re.search(r"<title[^>]*>(.*?)</title>", page, re.I | re.S)
    title = clean(match.group(1)) if match else ""
    if re.search(r"just a moment|attention required|access denied|domain.*for sale", title, re.I):
        raise RuntimeError("bot check or parked page")
    name = pick_name(tags, title, launch["name"], host)[:60]
    tagline = tags.get("description") or tags.get("og:description") or launch["hint"] or title or name

    emails = find_emails(page, host)
    for path in ("/contact", "/privacy", "/terms"):
        if emails:
            break
        try:
            time.sleep(1)
            emails = find_emails(fetch(urljoin(url, path))[1], host)
        except Exception:
            pass  # many sites lack these pages
    return {"host": host, "url": url, "name": name, "tagline": tagline,
            "email": emails[0] if emails else ""}


def listing(lead):
    text = lead["tagline"].lower()
    category = next((c for c, rx in CATEGORIES.items() if re.search(rx, text)), "Productivity")
    slug = re.sub(r"[^a-z0-9]+", "-", lead["name"].lower()).strip("-") or lead["host"].replace(".", "-")
    tagline = lead["tagline"]
    short = tagline if len(tagline) <= 100 else tagline[:97].rsplit(" ", 1)[0] + "..."
    return {"id": slug, "slug": slug, "name": lead["name"], "tagline": short, "description": tagline,
            "url": lead["url"], "category": category, "platforms": ["Web"],
            "pricingModel": "Freemium",  # guess: check before merging
            "alternativesTo": [], "tier": "standard", "upvotes": 0, "dofollow": False, "editorial": True}


def safe_cell(value):
    """Stop spreadsheets from running scraped text as a formula."""
    return "'" + value if value.startswith(("=", "+", "-", "@")) else value


def save(lead):
    """Write each result as soon as it is found, so Ctrl+C loses nothing."""
    new_file = not LEADS.exists() or LEADS.stat().st_size == 0
    query = urlencode({"url": lead["url"], "name": lead["name"]})
    with open(LEADS, "a", newline="", encoding="utf-8-sig" if new_file else "utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        if new_file:
            writer.writeheader()
        writer.writerow({"name": safe_cell(lead["name"]), "url": lead["url"],
                         "tagline": safe_cell(lead["tagline"]), "email": lead["email"],
                         "prefilled_link": f"https://buildersbay.org/submit?{query}",
                         "status": "pending" if lead["email"] else "no_email"})
    items = json.loads(NEW_LISTINGS.read_text(encoding="utf-8")) if NEW_LISTINGS.exists() else []
    items.append(listing(lead))
    NEW_LISTINGS.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")


def main():
    args = argparse.ArgumentParser(description="Find indie launches and contact emails.")
    args.add_argument("--limit", type=int, default=15)
    opts = args.parse_args()

    seen = known_hosts()
    saved = with_email = 0
    for source in (hn_launches, ph_launches):
        if saved >= opts.limit:
            break
        try:
            for launch in source():
                if saved >= opts.limit:
                    break
                host = host_of(launch["url"])
                if (not launch["url"].startswith(("http://", "https://")) or not host
                        or matches(host, SKIP) or host in seen):
                    continue
                seen.add(host)
                try:
                    lead = inspect(launch)
                except Exception as error:
                    print(f"skip {host}: {error}")
                    continue
                if matches(lead["host"], SKIP) or (lead["host"] != host and lead["host"] in seen):
                    continue
                seen.add(lead["host"])
                save(lead)
                saved += 1
                with_email += bool(lead["email"])
                print(f"{lead['name']}: {lead['email'] or 'no email'}")
                time.sleep(1)
        except PermissionError:
            raise SystemExit("Could not write the output files. Close leads.csv if it is open in Excel.")
        except Exception as error:
            print(f"{source.__name__} failed: {error}")

    print(f"Saved {saved} new leads ({with_email} with an email) to {LEADS}")


if __name__ == "__main__":
    main()
