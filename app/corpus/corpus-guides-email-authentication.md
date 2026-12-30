# Stop others sending email as you (https://neon1.tech/knowledge/guides/email-authentication/)

What SPF, DKIM, and DMARC do, why Gmail and Outlook now expect them, and how to turn them on without losing your own mail.

**Summary**

- Three DNS records prove your mail is really from you: SPF, DKIM, and DMARC.
- Start DMARC in report-only mode, fix every service that sends as you, then move to quarantine and reject. [See the steps](#turn-it-on-safely).

Anyone can put your address in the From line. Three records in your domain's DNS let receiving mail servers check whether a message really came from you.

## The three records

| Record | What it says | Where it's set |
|---|---|---|
| SPF | Which servers may send mail for your domain | One TXT record on the domain |
| DKIM | A signature on each message that proves it wasn't changed | A key your email provider gives you, published in DNS |
| DMARC | What receivers should do when SPF or DKIM fails, and where to send reports | A TXT record at `_dmarc` on the domain |

Gmail and Yahoo require SPF or DKIM from every sender, and all three from anyone sending in bulk. Microsoft now asks the same of bulk senders to Outlook.com. Without them, your invoices and replies land in spam.

## Turn it on safely

1. **List everything that sends as you.** Include your mailbox provider, website forms, invoicing and payroll, newsletters, and the copier that emails scans.
2. **Set up SPF.** Put each of those services in one record. More than one SPF record breaks it.
3. **Turn on DKIM.** Do it in your mail provider and in each service that supports it.
4. **Add DMARC in report-only mode.** Use `p=none` with a reporting address. Read the reports for two to four weeks.
5. **Fix each failing sender.** The reports name them.
6. **Tighten the policy.** Move to `p=quarantine`, then `p=reject` once the reports are clean.

> [!warning]
> Jumping straight to `p=reject` can silently drop your own invoices or payroll mail. Move one step at a time.

## Domains that don't send mail

A parked or spare domain can still be spoofed. Publish an SPF record that allows no one (`v=spf1 -all`) and a DMARC record at `p=reject`.

## Sources

- [Email sender guidelines](https://support.google.com/a/answer/81126), Google: what Gmail requires of senders.
- [DMARC overview](https://dmarc.org/overview/), DMARC.org: how the three records work together.
- [Email security and anti-spoofing](https://www.ncsc.gov.uk/collection/email-security-and-anti-spoofing), UK National Cyber Security Centre: a staged rollout and domains that don't send mail.
- [Cybersecurity for small business: email authentication](https://www.ftc.gov/business-guidance/small-businesses/cybersecurity#email_authentication), US Federal Trade Commission: why a small business should set it up.
