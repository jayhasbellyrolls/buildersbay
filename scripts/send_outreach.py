#!/usr/bin/env python3
"""Send short plain-text notes to the pending leads in scripts/leads.csv.

Usage:  python scripts/send_outreach.py --dry-run
        python scripts/send_outreach.py [--limit 15]

Status values: pending -> sending -> sent (or failed). A row left as "sending"
means the run broke mid-send: check Gmail's Sent folder before changing it.
"""
import argparse, csv, re, smtplib, time
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path

LEADS = Path(__file__).resolve().parent / "leads.csv"
ALIAS = "submissions@buildersbay.org"
LOGIN = "jayhasbellyrolls@gmail.com"
DELAY = 45
EMAIL_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._%+-]*@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}")
BODY = """Hey \u2014 I came across {name} and set up a pre-filled submission page for it on BuildersBay (https://buildersbay.org), a directory that helps builders, search engines, and AI assistants discover software.

You can review, edit, and submit it here using your pre-filled link:
{prefilled_link}

Best,
Jay

If you'd rather not hear from me, just reply 'stop' and I won't email again.
"""


def read_leads():
    if not LEADS.exists():
        raise SystemExit("No leads.csv yet. Run scripts/scrape_tools.py first.")
    with open(LEADS, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def write_leads(fields, rows):
    """Replace the file in one step so an interrupted write cannot corrupt it."""
    temp = LEADS.with_suffix(".csv.tmp")
    with open(temp, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    try:
        temp.replace(LEADS)
    except PermissionError:
        raise SystemExit("Cannot update leads.csv. Close it in Excel and run again.")


def pending(rows):
    """Pending rows with a valid address, never the same address twice."""
    used = {r["email"].strip().lower() for r in rows if r["status"] in ("sent", "sending")}
    queue = []
    for row in rows:
        email = (row["email"] or "").strip().lower()
        if row["status"] == "pending" and EMAIL_RE.fullmatch(email) and email not in used:
            used.add(email)
            queue.append(row)
    return queue


def build(row, sender):
    name = " ".join(row["name"].split())
    if name.startswith(("'=", "'+", "'-", "'@")):
        name = name[1:]
    message = EmailMessage()
    message["From"] = formataddr(("Jay", sender))
    message["To"] = row["email"].strip()
    message["Subject"] = f"Quick note on {name}"
    message.set_content(BODY.format(name=name, prefilled_link=row["prefilled_link"]))
    return message


def connect(login, password):
    server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30)
    server.login(login, password)
    return server


def main():
    args = argparse.ArgumentParser(description="Send outreach emails to pending leads.")
    args.add_argument("--dry-run", action="store_true", help="print the emails, send nothing")
    args.add_argument("--limit", type=int, default=15)
    opts = args.parse_args()

    fields, rows = read_leads()
    queue = pending(rows)[:max(opts.limit, 0)]
    if not queue:
        print("No pending leads with a valid email.")
        return

    if opts.dry_run:
        for row in queue:
            message = build(row, ALIAS)
            print("-" * 60)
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
        print(f"  {row['email']}  ({row['name']})")
    if input("Type SEND to confirm: ").strip() != "SEND":
        raise SystemExit("Cancelled. Nothing sent.")

    for number, row in enumerate(queue, 1):
        message = build(row, sender)
        try:
            server = connect(login, password)
        except (smtplib.SMTPException, OSError) as error:
            raise SystemExit(f"Connection failed, stopping: {error}")
        # Marked before sending: a crash can then never cause a second copy.
        row["status"] = "sending"
        write_leads(fields, rows)
        try:
            server.send_message(message)
        except smtplib.SMTPRecipientsRefused as error:
            row["status"] = "failed"
            write_leads(fields, rows)
            print(f"[{number}/{len(queue)}] refused {row['email']}: {error}")
        except (smtplib.SMTPException, OSError) as error:
            raise SystemExit(f"Send to {row['email']} failed, stopping: {error}\n"
                             "The row is marked 'sending'. Check Gmail's Sent folder before retrying.")
        else:
            row["status"] = "sent"
            write_leads(fields, rows)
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
