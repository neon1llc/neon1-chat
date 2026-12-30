# How to change IT providers (https://neon1.tech/knowledge/guides/changing-it-providers/)

How a small office moves to a new IT provider without losing its email, files, or domain.

**Summary**

- Before you give notice, make sure the business itself can sign in as an admin to its domain, email, and backups.
- Get the records in writing, overlap the two providers by two to four weeks, and remove the old one's access last.
- If the old provider won't cooperate, [start with the domain](#if-they-refuse).

The risk is in what only the old provider can reach. Find that out while you're still on good terms.

## Before you give notice

Sign in yourself to each of these, as an admin, from an account the business owns:

- [ ] The domain registrar. Check that the business is the registered owner, not the provider
- [ ] DNS, which points your website and email to the right place, if it's hosted somewhere else
- [ ] Email and files, such as Microsoft 365 or Google Workspace
- [ ] Backups. Restore one file from at least a month ago
- [ ] The phone system, the internet account, and the website host

If you can't get in, ask for admin access now, as an ordinary request. [Own your domain, accounts, and records](https://neon1.tech/knowledge/guides/own-your-accounts/) covers how each should be set up.

Then read the contract for the notice period, the exit fees, and who owns the equipment and licenses. Some contracts renew by themselves on a set date.

## What to ask for in writing

| Get | Because without it |
|---|---|
| Admin sign-ins for every system, in a password manager | You start again with each vendor's account recovery |
| A list of systems, users, devices, and renewal dates | The new provider guesses, and something expires |
| The network diagram, Wi-Fi details, and the firewall's saved settings | A failed router takes days to replace |
| Where backups are, how long they're kept, and any encryption key | Old backups can't be opened |
| Licenses they resell to you, and the date each one ends | Email or software stops when they cancel it |
| Open problems and unfinished work | You find out from your staff |

Ask for passwords through a shared vault, never by email.

## The order that works

1. **Choose the new provider.** Have them read the list and say what's missing.
2. **Give notice in writing.** Name the last day and what you expect by then. Plan two to four weeks when both have access.
3. **Move the licenses.** Email or software bought through the old provider has to move to the new one, or to you, before the old one cancels it. Google says a Workspace transfer doesn't affect your data or interrupt service. Ask the same question about everything else.
4. **Swap one system at a time.** Start with something small. Leave email for a quiet day, never the one before payroll. If the domain is already in an account you control, it can stay where it is.
5. **Start new backups before the old ones stop.** Restore a file from them to be sure.
6. **Remove the old provider last.** Use the list below, on the agreed day.

## Remove the old provider's access

- [ ] Their admin accounts in every system, and any shared password they knew
- [ ] Partner access. In Microsoft 365, open Partner relationships in the admin center. In Google Workspace, open Reseller management. This access isn't in the normal user list
- [ ] Remote control and monitoring software on every computer and server
- [ ] VPN accounts, firewall logins, and the Wi-Fi password
- [ ] Recovery emails, phone numbers, and sign-in codes that go to them
- [ ] Forwarding rules and shared mailboxes that copy them
- [ ] Alarm, camera, and door codes

Keep their records and old backups until you know how long you need them. A month later, check the sign-in logs for their accounts.

## If they refuse

- **Pay what isn't in dispute,** and put your request in writing with a date.
- **Start with the domain.** If the business is the registered owner, ask the registrar directly. For .com and other generic endings, the registrar has to give the owner the transfer code within five calendar days, and it can't hold a transfer to collect for other services.
- **If the provider is listed as the owner,** the registrar answers to them. Gather proof that the domain is yours, such as invoices and old emails, and ask your lawyer about it early.
- **For email and cloud accounts,** use Microsoft's or Google's account recovery for business owners.

Don't lock the provider out in anger. They may be the only one who can fix what breaks that night.

## What to ask the next one

- Will every account be in our name, with two admins from our side?
- What does the monthly price include, and what costs extra?
- Who answers, during which hours, and how fast?
- Do you use a second sign-in step on every account that reaches our systems?
- If you have a security incident, how soon will you tell us?
- What do we get on the day we leave, and what does it cost?

Get the last answer into the contract. [Ways to get technology work done](https://neon1.tech/knowledge/landscape/where-else-to-get-help/) compares the kinds of help.

## Where neon1 fits

neon1 can take stock before you give notice, plan the move, and carry out the parts that need care, such as the domain, email, and backups. For a daily help desk or someone to answer at 2 a.m., it can help you compare providers and check what they promise. See [Ways to engage](https://neon1.tech/knowledge/engagement/ways-to-engage/).

## Sources

- [Choosing a managed service provider](https://www.ncsc.gov.uk/guidance/choosing-a-managed-service-provider-msp), UK National Cyber Security Centre, November 2025: what a contract should say about ending, incidents, and access.
- [Risk considerations for managed service provider customers](https://www.cisa.gov/sites/default/files/publications/cisa-insights_risk-considerations-for-msp-customers_508.pdf), US Cybersecurity and Infrastructure Security Agency: keep your own logs and backups, and limit a provider's access.
- [Transfer Policy](https://www.icann.org/resources/pages/transfer-policy-2024-02-21-en), ICANN: the five days, who approves a transfer, and when a registrar can refuse.
- [End a partner's access](https://learn.microsoft.com/en-us/partner-center/customers/gdap-customer-terminate), Microsoft: Partner relationships in the admin center.
- [Transfer subscriptions between Google and resellers](https://knowledge.workspace.google.com/admin/billing/transfer-subscriptions-between-google-and-resellers), Google.
