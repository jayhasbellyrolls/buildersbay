#!/usr/bin/env python3
"""Find fresh indie software launches and their public contact emails.

Usage:  python scripts/scrape_tools.py [--limit 30] [--page 1]

--limit is the number of new leads WITH an email to find. --page goes further back in Show HN
(1 = newest 100 posts, 2 = the 100 before those).

Sources: Hacker News (Algolia API), the Product Hunt feed, SaaSHub and AlternativeTo.
SaaSHub and AlternativeTo need Playwright (pip install playwright && playwright install chromium);
without it they are skipped. The browser runs headless, so no window appears.
Everything else is standard library.
Appends to scripts/leads.csv and scripts/new_listings.json (review entries, then
paste them into "listings" in data/tools.json).
"""
import argparse, csv, gzip, html, json, re, time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import parse_qs, quote, urljoin, urlparse
from urllib.request import Request, urlopen

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

HN_API = "https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=100"
PH_FEED = "https://www.producthunt.com/feed"
SAASHUB_PAGES = ("https://www.saashub.com",)
ALTERNATIVETO_PAGES = ()  # found through DuckDuckGo only
DDG_SEARCH = "https://html.duckduckgo.com/html/?df=m&q="  # df=m: results from the past month
CHALLENGE_TITLE = r"just a moment|attention required|access denied"
PLAYWRIGHT_TIP = "Tip: pip install playwright && playwright install chromium"
MAX_PRODUCT_PAGES = 40  # most product pages opened per site in one run
# SaaSHub paths that look like a product page but are not one.
SAASHUB_NOT_PRODUCTS = {"about", "blog", "categories", "contact", "login", "privacy", "recently-verified",
                        "register", "search", "submit", "terms", "pricing", "faq", "newsletter"}
AGENT = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

SCRIPTS = Path(__file__).resolve().parent
TOOLS_JSON = SCRIPTS.parent / "data" / "tools.json"
LEADS = SCRIPTS / "leads.csv"
NEW_LISTINGS = SCRIPTS / "new_listings.json"
BASE_FIELDS = ["name", "url", "tagline", "email", "prefilled_link", "status"]
FIELDS = BASE_FIELDS + ["source", "last_sent_at"]
DEFAULT_SOURCE = "Hacker News"

SKIP = ("github.com", "youtube.com", "youtu.be", "x.com", "twitter.com", "medium.com",
        "substack.com", "apple.com", "play.google.com", "producthunt.com", "ycombinator.com",
        "saashub.com", "alternativeto.net", "facebook.com", "linkedin.com", "instagram.com")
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


def hn_launches(page_number=1):
    hits = json.loads(fetch(f"{HN_API}&page={page_number - 1}")[1]).get("hits", [])  # API counts from 0
    if not hits:
        print(f"Hacker News: nothing on page {page_number}")
    for hit in hits:
        if not hit.get("url"):
            continue
        title = re.sub(r"^Show HN:\s*", "", clean(hit.get("title")), flags=re.I)
        parts = re.split(r"\s+[\u2013\u2014-]\s+|:\s+|,\s+", title, maxsplit=1)
        yield {"url": hit["url"], "name": parts[0], "hint": parts[-1], "source": "Hacker News"}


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
        yield {"url": url, "name": name, "hint": hint, "source": "Product Hunt"}
    if blocked:
        print(f"Product Hunt: {blocked} links could not be followed")


def product_path(source, url):
    """The address of a product's page on the listing site, or None for any other link."""
    parsed = urlparse(url)
    path = parsed.path.rstrip("/")
    if source == "SaaSHub":
        slug = path.lstrip("/")
        if (host_of(url) == "saashub.com" and re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug)
                and slug not in SAASHUB_NOT_PRODUCTS and not slug.endswith("-alternatives")):
            return f"https://www.saashub.com/{slug}"
    else:
        match = re.fullmatch(r"/software/([^/]+)(?:/about)?", path)
        if host_of(url) == "alternativeto.net" and match:
            return f"https://alternativeto.net/software/{match.group(1)}/about/"
    return None


def page_links(page):
    return page.eval_on_selector_all("a[href]", """els => els.map(a => ({
        href: a.href, rel: a.rel || '',
        text: (a.innerText || a.title || a.getAttribute('aria-label') || '').trim()}))""")


def website_link(context, links, listing_host):
    """The product's own site: a link labelled as its website, or showing its domain as text."""
    for link in links:
        href, text = link["href"], " ".join(link["text"].split()).lower()
        if not href.startswith(("http://", "https://")) or "sponsored" in link["rel"]:
            continue
        labelled = re.search(r"\b(official (web ?)?site|official website|visit (the )?(web ?)?site)\b", text) \
            or text in ("website", "visit")
        host = host_of(href)
        if not (labelled or text.removeprefix("www.").rstrip("/") == host):
            continue
        if host == listing_host:  # a redirect through the listing site: follow it
            try:
                href = context.request.get(href, timeout=15000).url
            except Exception:
                continue
            host = host_of(href)
        if host and not matches(host, SKIP):
            return href
    return None


def search_products(source):
    """Product pages found through DuckDuckGo."""
    domain = "saashub.com" if source == "SaaSHub" else "alternativeto.net"
    try:
        results = fetch(DDG_SEARCH + quote(f"site:{domain}"))[1]
    except Exception as error:
        print(f"{source}: DuckDuckGo search failed: {error}")
        return []
    products = []
    for href in re.findall(r'href="([^"]+)"', results):
        href = html.unescape(href)
        # Result links are redirects that carry the real address in "uddg".
        target = parse_qs(urlparse(href).query).get("uddg", [href])[0]
        if not target.startswith(("http://", "https://")):
            continue
        product = product_path(source, target)
        if product and product not in products:
            products.append(product)
    print(f"{source}: DuckDuckGo found {len(products)} product links")
    return products


def launch_browser(playwright):
    """No window: installed Google Chrome if there is one, else Playwright's Chromium."""
    options = {"headless": True, "args": ["--disable-blink-features=AutomationControlled"]}
    try:
        return playwright.chromium.launch(channel="chrome", **options)
    except Exception:
        return playwright.chromium.launch(**options)


def browser_launches(source, listing_pages, known, want):
    """Collect up to `want` new tools with a headless browser, then close it."""
    if sync_playwright is None:
        return []
    found, hosts = [], set()
    with sync_playwright() as playwright:
        try:
            browser = launch_browser(playwright)
        except Exception as error:
            print(f"{source} skipped, Chromium did not start: {str(error).splitlines()[0]}")
            print(PLAYWRIGHT_TIP)
            return []
        # No user agent override: the browser's own one matches its real version.
        context = browser.new_context(locale="en-US")
        page = context.new_page()

        def visit(url):
            response = page.goto(url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(2000)
            challenged = re.search(CHALLENGE_TITLE, page.title(), re.I)
            if challenged:  # some checks clear by themselves after a few seconds
                page.wait_for_timeout(10000)
                if re.search(CHALLENGE_TITLE, page.title(), re.I):
                    raise RuntimeError("blocked by a bot check")
            elif response and response.status >= 400:
                raise RuntimeError(f"HTTP {response.status}")
            return page_links(page)

        products = []
        for listing_url in listing_pages:
            try:
                for link in visit(listing_url):
                    product = product_path(source, link["href"])
                    if product and product not in products:
                        products.append(product)
            except Exception as error:
                print(f"{source}: could not read {listing_url}: {str(error).splitlines()[0]}")

        products += [p for p in search_products(source) if p not in products]

        failures = 0  # in a row
        for product in products[:MAX_PRODUCT_PAGES]:
            if len(found) >= want:
                break
            if failures >= 3:
                print(f"{source}: 3 product pages failed in a row, stopping")
                break
            try:
                links = visit(product)
                failures = 0
                url = website_link(context, links, host_of(product))
                if not url or host_of(url) in known | hosts:
                    continue
                heading = page.locator("h1").first
                name = clean(heading.inner_text(timeout=3000)) if heading.count() else ""
                name = re.sub(r"\s+(alternatives|reviews?)\b.*$", "", name, flags=re.I)
                name = name or product.removesuffix("/about/").rsplit("/", 1)[-1].replace("-", " ").title()
                hosts.add(host_of(url))
                found.append({"url": url, "name": name, "hint": "", "source": source})
            except Exception as error:
                failures += 1
                print(f"{source}: skip {product}: {str(error).splitlines()[0]}")
        browser.close()
    if not found:
        print(f"{source}: no new tools found ({len(products)} product links seen). "
              "If that is 0, the site blocked the browser or changed its layout.")
    return found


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
    """Read leads.csv, filling in the columns that older files do not have."""
    if not LEADS.exists():
        return []
    with open(LEADS, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        columns = set(reader.fieldnames or [])
        if columns and (set(BASE_FIELDS) - columns or columns - set(FIELDS)):
            raise SystemExit(f"{LEADS} has different columns. Rename it and run again.")
        rows = list(reader)
    for row in rows:
        row["source"] = row.get("source") or DEFAULT_SOURCE
        row["last_sent_at"] = row.get("last_sent_at") or ""
        if row["status"] == "sent":  # status written by the previous send script
            row["status"] = "sent_1"
    return rows


def write_leads(rows):
    """Replace the file in one step so an interrupted write cannot corrupt it."""
    temp = LEADS.with_suffix(".csv.tmp")
    with open(temp, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    try:
        temp.replace(LEADS)
    except PermissionError:
        raise SystemExit("Cannot update leads.csv. Close it in Excel and run again.")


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


def submit_link(url, name):
    """Readable pre-filled link. Characters that would break it (space, &, #) stay encoded."""
    return (f"https://buildersbay.org/submit?url={quote(url, safe=':/')}"
            f"&name={quote(name, safe='')}")


def save(lead):
    """Write each result as soon as it is found, so Ctrl+C loses nothing."""
    new_file = not LEADS.exists() or LEADS.stat().st_size == 0
    with open(LEADS, "a", newline="", encoding="utf-8-sig" if new_file else "utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        if new_file:
            writer.writeheader()
        writer.writerow({"name": safe_cell(lead["name"]), "url": lead["url"],
                         "tagline": safe_cell(lead["tagline"]), "email": lead["email"],
                         "prefilled_link": submit_link(lead["url"], lead["name"]),
                         "status": "pending" if lead["email"] else "no_email",
                         "source": lead["source"], "last_sent_at": ""})
    items = json.loads(NEW_LISTINGS.read_text(encoding="utf-8")) if NEW_LISTINGS.exists() else []
    items.append(listing(lead))
    NEW_LISTINGS.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")


def main():
    args = argparse.ArgumentParser(description="Find indie launches and contact emails.")
    args.add_argument("--limit", type=int, default=30, help="new leads with an email to find")
    args.add_argument("--page", type=int, default=1, help="Show HN page, 1 = newest")
    opts = args.parse_args()
    if opts.page < 1:
        args.error("--page must be 1 or higher")

    if LEADS.exists():
        write_leads(read_leads())  # adds any missing columns before new rows are appended
    seen = known_hosts()
    saved = with_email = 0
    if sync_playwright is None:
        print(PLAYWRIGHT_TIP)

    def hacker_news():
        yield from hn_launches(opts.page)

    def saashub():
        yield from browser_launches("SaaSHub", SAASHUB_PAGES, seen, opts.limit)

    def alternativeto():
        yield from browser_launches("AlternativeTo", ALTERNATIVETO_PAGES, seen, opts.limit)

    # Take one tool from each source in turn, so the first source cannot use up the whole limit.
    active = [(source.__name__, source()) for source in (hacker_news, ph_launches, saashub, alternativeto)]
    while active and with_email < opts.limit:
        source_name, launches = active.pop(0)
        try:
            launch = next(launches, None)
            if launch is None:
                continue
            active.append((source_name, launches))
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
            lead["source"] = launch["source"]
            save(lead)
            saved += 1
            with_email += bool(lead["email"])
            print(f"{lead['name']}: {lead['email'] or 'no email'}")
            time.sleep(1)
        except PermissionError:
            raise SystemExit("Could not write the output files. Close leads.csv if it is open in Excel.")
        except Exception as error:
            print(f"{source_name} failed: {error}")

    print(f"Saved {saved} new leads ({with_email} with an email) to {LEADS}")


if __name__ == "__main__":
    main()
