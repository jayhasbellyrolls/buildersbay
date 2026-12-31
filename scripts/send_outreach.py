#!/usr/bin/env python3
"""Send plain-text outreach and one follow-up to the leads in scripts/leads.csv.

Usage:  python scripts/send_outreach.py --dry-run
        python scripts/send_outreach.py [--limit 15]

The wording lives in scripts/templates/email_1.txt (first email) and email_2.txt (follow-up).
First line "Subject: ...", then a blank line and the body. Placeholders: {name}, {source},
{prefilled_link}. A deleted file falls back to the default wording below.

Status values: pending -> sent_1 -> sent_2 (or opted_out / submitted / skip / failed).
Replies are not read automatically: set opted_out or submitted by hand before running.
A row left as "sending" means the run broke mid-send: check Gmail's Sent folder, then set
it to sent_1 or sent_2 (with last_sent_at) if it went out, or back to its old status if not.
"""
import argparse, hashlib, re, smtplib, time
from datetime import date
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from scrape_tools import DEFAULT_SOURCE, LEADS, read_leads, submit_link, write_leads

ALIAS = "submissions@buildersbay.org"
LOGIN = "jayhasbellyrolls@gmail.com"
DELAY = 45
FOLLOW_UP_DAYS = 3
EMAIL_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._%+-]*@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}")

TEMPLATES = Path(__file__).resolve().parent / "templates"
DEFAULTS = {
    "email_1.txt": """Subject: {name} on BuildersBay

Hey,

Saw {name} on {source} and put together a listing for it on BuildersBay.

Your listing gets a permanent page that people, search engines and AI assistants can find and read.

It's free and takes ~2 mins to check and submit here:
{prefilled_link}

Reply "stop" if you don't want follow-ups.

Jay
""",
    "email_2.txt": """Subject: Re: {name} on BuildersBay

Hey,

Just bumping this in case you missed it.

Listing {name} on BuildersBay is free, gives you a permanent page that people, search engines and AI assistants can find and read, and takes ~2 mins since your info is already filled in here:
{prefilled_link}

Reply "stop" if you want me to take you off the list.

Jay
""",
}


def load_template(filename):
    """Return (subject, body) from the .txt file, or the default if the file was deleted."""
    path = TEMPLATES / filename
    try:
        text = path.read_text(encoding="utf-8-sig")  # Notepad may add a BOM
    except FileNotFoundError:
        print(f"{path} not found, using the default wording.")
        text = DEFAULTS[filename]
    except UnicodeDecodeError:
        raise SystemExit(f"{path} is not UTF-8. Save it as UTF-8 and run again.")
    first, _, body = text.partition("\n")
    subject = first[len("Subject:"):].strip()
    if not first.lower().startswith("subject:") or not subject or not body.strip():
        raise SystemExit(f"{path} needs 'Subject: ...' on line 1, a blank line, then the email.")
    return subject, body.lstrip("\n")


def fill(text, values):
    """Replace only the known placeholders, so other braces in your wording are harmless."""
    return re.sub(r"\{(name|source|prefilled_link)\}", lambda m: values[m.group(1)], text)


def clean_link(link):
    """Rewrite links saved by the older scraper (url=https%3A%2F%2F...) into the readable form."""
    if "%3A%2F%2F" not in link:
        return link
    query = parse_qs(urlparse(link).query)
    if "url" not in query or "name" not in query:
        return link
    return submit_link(query["url"][0], query["name"][0])


def status_of(row):
    return (row["status"] or "").strip().lower()


def email_of(row):
    return (row["email"] or "").strip().lower()


def days_since(value):
    """Days since a YYYY-MM-DD date, or None if it is blank or unreadable."""
    try:
        return (date.today() - date.fromisoformat(value.strip())).days
    except ValueError:
        return None


def build_queue(rows):
    """Due follow-ups first, then new leads. Never the same address twice."""
    def addresses(*statuses):
        return {email_of(r) for r in rows if status_of(r) in statuses}

    no_initial = addresses("sent_1", "sent_2", "sending", "opted_out", "submitted")
    no_follow_up = addresses("sent_2", "sending", "opted_out", "submitted")
    follow_ups, initials, queued = [], [], set()
    for row in rows:
        email, status = email_of(row), status_of(row)
        if not EMAIL_RE.fullmatch(email) or email in queued:
            continue
        if status == "sent_1" and email not in no_follow_up:
            age = days_since(row["last_sent_at"])
            if age is None:
                print(f"No follow-up for {email}: last_sent_at must be YYYY-MM-DD, "
                      f"found '{row['last_sent_at']}'.")
            elif age >= FOLLOW_UP_DAYS:
                follow_ups.append(row)
                queued.add(email)
        elif status == "pending" and email not in no_initial:
            initials.append(row)
            queued.add(email)
    return follow_ups + initials


def thread_id(row):
    """The same ID every run, so the follow-up can point back to the first email."""
    key = f"{email_of(row)}|{row['url']}".encode("utf-8")
    return f"<{hashlib.sha256(key).hexdigest()[:32]}@buildersbay.org>"


def build(row, sender, templates):
    follow_up = status_of(row) == "sent_1"
    name = " ".join(row["name"].split())
    if name.startswith(("'=", "'+", "'-", "'@")):
        name = name[1:]
    values = {"name": name, "source": row["source"].strip() or DEFAULT_SOURCE,
              "prefilled_link": clean_link(row["prefilled_link"])}
    subject, body = templates[1 if follow_up else 0]
    message = EmailMessage()
    message["From"] = formataddr(("Jay", sender))
    message["To"] = row["email"].strip()
    message["Subject"] = fill(subject, values)
    if follow_up:
        message["In-Reply-To"] = message["References"] = thread_id(row)
    else:
        message["Message-ID"] = thread_id(row)
    message.set_content(fill(body, values))
    return message


def label(row):
    return "follow-up" if status_of(row) == "sent_1" else "initial"


def connect(login, password):
    server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30)
    server.login(login, password)
    return server


def main():
    args = argparse.ArgumentParser(description="Send outreach and follow-up emails to leads.")
    args.add_argument("--dry-run", action="store_true", help="print the emails, send nothing")
    args.add_argument("--limit", type=int, default=15)
    opts = args.parse_args()

    if not LEADS.exists():
        raise SystemExit("No leads.csv yet. Run scripts/scrape_tools.py first.")
    rows = read_leads()
    queue = build_queue(rows)[:max(opts.limit, 0)]
    if not queue:
        print("Nothing to send: no pending leads and no follow-ups due.")
        return
    # Read once per run, so an edit made while sending does not change emails halfway through.
    templates = load_template("email_1.txt"), load_template("email_2.txt")

    if opts.dry_run:
        for row in queue:
            message = build(row, ALIAS, templates)
            print("-" * 60)
            print(f"Type: {label(row)}")
            for header in ("From", "To", "Subject"):
                print(f"{header}: {message[header]}")
            print()
            print(message.get_content())
        print(f"Dry run: {len(queue)} emails, nothing sent.")
        return

    login = input(f"Gmail login [{LOGIN}]: ").strip() or LOGIN
    password = input("Google App Password: ").replace(" ", "")
    sender = input(f"Send As alias [{ALIAS}] (type none to use the login): ").strip() or ALIAS
    if sender.lower() == "none":
        sender = login

    try:
        connect(login, password).quit()
    except (smtplib.SMTPException, OSError) as error:
        raise SystemExit(f"Could not sign in: {error}")

    print(f"\nReady to send {len(queue)} emails from {sender}:")
    for row in queue:
        print(f"  [{label(row)}] {row['email']}  ({row['name']})")
    if any(label(row) == "follow-up" for row in queue):
        print("Check your inbox first. If anyone replied or submitted, do not type SEND: "
              "update leads.csv and run again.")
    if input("Type SEND to confirm: ").strip() != "SEND":
        raise SystemExit("Cancelled. Nothing sent.")

    for number, row in enumerate(queue, 1):
        message = build(row, sender, templates)
        next_status = "sent_2" if status_of(row) == "sent_1" else "sent_1"
        try:
            server = connect(login, password)
        except (smtplib.SMTPException, OSError) as error:
            raise SystemExit(f"Connection failed, stopping: {error}")
        # Marked before sending: a crash can then never cause a second copy.
        row["status"] = "sending"
        write_leads(rows)
        try:
            server.send_message(message)
        except smtplib.SMTPRecipientsRefused as error:
            row["status"] = "failed"
            write_leads(rows)
            print(f"[{number}/{len(queue)}] refused {row['email']}: {error}")
        except (smtplib.SMTPException, OSError) as error:
            raise SystemExit(f"Send to {row['email']} failed, stopping: {error}\n"
                             "The row is marked 'sending'. Check Gmail's Sent folder before retrying.")
        else:
            row["status"] = next_status
            row["last_sent_at"] = date.today().isoformat()
            write_leads(rows)
            print(f"[{number}/{len(queue)}] sent to {row['email']}")
        try:
            server.quit()
        except (smtplib.SMTPException, OSError):
            pass
        if number < len(queue):
            time.sleep(DELAY)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        raise SystemExit("\nStopped.")
