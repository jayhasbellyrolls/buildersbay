#!/usr/bin/env python3
"""Scrape newly listed tools from SaaSHub.

Usage:  pip install beautifulsoup4
        python scripts/scrape_tools.py [--limit 20] [--page URL]

Writes scripts/scraped_tools.json (check entries, then paste them into "listings"
in data/tools.json) and scripts/leads.csv.
"""
import argparse, csv, json, re, time, urllib.robotparser
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup

BASE = "https://www.saashub.com"
AGENT = "BuildersBayBot/1.0 (+https://buildersbay.org)"
OUT = Path(__file__).parent
SKIP = ("saashub.com", "twitter.com", "x.com", "facebook.com", "linkedin.com", "github.com",
        "youtube.com", "instagram.com", "reddit.com", "producthunt.com", "google.com")
# First match wins; anything else becomes Productivity.
CATEGORIES = {"AI Tools": r"\b(ai|gpt|llm)\b", "Developer Tools": r"developer|\bapi\b|code|database|hosting",
              "Marketing": r"market|seo|email|analytics|social", "Finance": r"financ|invoic|payment|account|budget",
              "Design": r"design|image|video|photo"}

robots = urllib.robotparser.RobotFileParser()


def fetch(url):
    time.sleep(2)  # be polite
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=20) as res:
        return res.read().decode("utf-8", "replace")


def soup(url):
    if not robots.can_fetch(AGENT, url):
        raise RuntimeError("blocked by robots.txt")
    return BeautifulSoup(fetch(url), "html.parser")


def meta(page, key):
    tag = page.find("meta", attrs={"property": key}) or page.find("meta", attrs={"name": key})
    return (tag.get("content") or "").strip() if tag else ""


def website(page):
    """The product's own site: an outbound link labelled as such."""
    for a in page.find_all("a", href=True):
        host = urlparse(a["href"]).netloc.lower().removeprefix("www.")
        if not host or any(host == s or host.endswith("." + s) for s in SKIP):
            continue
        label = a.get_text(" ", strip=True).lower()
        if "visit" in label or "website" in label or host in label:
            return a["href"].split("?")[0]
    return ""


def parse(url):
    page = soup(url)
    h1 = page.find("h1")
    name = h1.get_text(" ", strip=True) if h1 else ""
    name = re.sub(r"\s+(Reviews?|Alternatives)\b.*$", "", name)
    site = website(page)
    if not name or not site:
        return None
    tagline = meta(page, "og:description") or meta(page, "description") or name
    text = tagline.lower()
    category = next((c for c, rx in CATEGORIES.items() if re.search(rx, text)), "Productivity")
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    short = tagline if len(tagline) <= 100 else tagline[:97].rsplit(" ", 1)[0] + "..."
    return {"id": slug, "slug": slug, "name": name, "tagline": short, "description": tagline,
            "url": site, "category": category, "platforms": ["Web"],
            "pricingModel": "Freemium",  # guess: check before merging
            "alternativesTo": [], "tier": "standard", "upvotes": 0, "dofollow": False, "editorial": True}


def safe_cell(value):
    """Stop spreadsheets from running scraped text as a formula."""
    return "'" + value if value.startswith(("=", "+", "-", "@")) else value


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--page", default=f"{BASE}/new", help="SaaSHub new or category page")
    args.add_argument("--limit", type=int, default=20)
    opts = args.parse_args()

    robots.parse(fetch(f"{BASE}/robots.txt").splitlines())

    links = []
    for a in soup(opts.page).find_all("a", href=True):
        url = urljoin(BASE, a["href"]).split("?")[0].split("#")[0]
        # Product pages are single-segment paths such as /tally-so
        if re.fullmatch(rf"{BASE}/[a-z0-9]+(-[a-z0-9]+)*", url) and not re.search(
                r"/(new|login|register|submit|categories|about|blog|best-.*)$", url):
            url = url.removesuffix("-alternatives")
            if url not in links:
                links.append(url)

    tools = []
    for url in links:
        if len(tools) >= opts.limit:
            break
        try:
            tool = parse(url)
        except Exception as error:
            print(f"skip {url}: {error}")
            continue
        if tool:
            tools.append(tool)
            print(f"found {tool['name']}")

    if not tools:
        raise SystemExit("Nothing found. SaaSHub may have changed its pages or blocked the request.")

    (OUT / "scraped_tools.json").write_text(json.dumps(tools, indent=2, ensure_ascii=False), encoding="utf-8")
    with open(OUT / "leads.csv", "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(["name", "url", "submit_link"])
        for t in tools:
            query = urlencode({"url": t["url"], "name": t["name"]})
            writer.writerow([safe_cell(t["name"]), t["url"], f"https://buildersbay.org/submit?{query}"])
    print(f"Saved {len(tools)} tools to {OUT}")


if __name__ == "__main__":
    main()
