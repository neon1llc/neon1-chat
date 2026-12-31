# How neon1 monitors and records activity (https://neon1.tech/knowledge/company/monitoring/)

What neon1 monitors and records on its website, what it never records, and how to turn it off.

**Summary**

- neon1.tech monitors and records visits to its public pages, with its own code. You can turn it off in your privacy choices, linked from the foot of a page.

neon1 monitors and records activity across its website and related services to protect users, maintain the security and integrity of its systems, and improve your experience. This page explains it. The [Privacy Policy](https://neon1.tech/knowledge/policies/privacy/) is the full statement.

## Where it happens

| Where | What happens |
|---|---|
| neon1.tech public pages, including the Knowledge Center | Monitoring and recording, as below. Knowledge Center forms are left out of session recordings |
| 1NEON, its demo, and its walkthrough | None of this monitoring. Servers keep security logs, and the portal keeps the records the Privacy Policy lists |
| bright | Its pages don't run this monitoring |
| Neo | Its panel is left out of recordings and clicks. The Privacy Policy covers what Neo keeps |

## What is recorded

| Category | What it includes | Kept for |
|---|---|---|
| Visits | Pages viewed, clicks, scrolling, time on a page, load speed, how quickly a page answers a press, how much it shifts while open, errors, pointer movement, repeated or unanswered clicks, time away from the tab, idle time, that something was copied or pasted and how much was copied, which form fields were used, for how long, and whether they were filled in, and that a form was sent | 90 days |
| Activity (session recordings) | A replay of the pages as you use them, to find what's confusing, improve the site, and spot abuse | 30 days |
| Device | Browser, operating system, language, time zone, screen and window size, the site or campaign that brought you, and similar details | 90 days |
| Network and location | IP address, network, connection details including a technical signature of your browser's connection, and country, region, and city | 90 days |
| Returns | A random ID saved in your browser | In your browser until 90 days after your last visit, or until you turn this off or clear it, and with each visit for 90 days |
| Security logs | For each file requested: IP address, browser, country, network, the page or file, and the response | 90 days, or up to a year if they show an attack |
| Flood counter | While monitoring sends, a one-way code made from your IP address and the date | About 7 days |

## What is monitored

| What | Why |
|---|---|
| Visits, and links between visits that share a return ID, a connection, or a device setup | See how the site is used and improve it |
| Common paths, return visits, and unusual visits | Find what's confusing or broken |
| Whether a connection is a hosting service, VPN, Tor, or automated | Tell people from bots |
| Which organization a business network belongs to | Know who's interested |
| Request logs, for signs of attack, and counted into totals that name no one, such as requests by hour and pages AI services read | Protect the site and its users, and see how it is read |
| Daily totals that name no address or visitor | Follow trends |

Daily totals are kept longer than the records above.

## What is never recorded

- What you type. Recording stops for the rest of the visit in that tab when you start typing, pasting, choosing a file, or searching. Autofilled words are left out too.
- Passwords, sign-in codes, and payment details.
- Client, learner, and chat content. This monitoring doesn't run inside 1NEON or bright, and leaves out Neo's panel.
- Coordinates or postal codes. Location stops at the city.

Form fields and menu choices are masked, editable areas are left out, and page addresses are recorded without anything after a "?", apart from campaign tags (utm_). Boxes you tick can show, in recordings and in the record of clicks.

## The promises

Each has an automated test, and a release fails if one breaks.

| Promise | How it's kept |
|---|---|
| What you type is never recorded | Recording stops at your first keystroke, paste, or dropped file, and no field's contents are sent |
| With returns off, a visit is never linked to another | No shared ID or connection is used to join it |
| In the EU, EEA, UK, Switzerland, and unknown countries, nothing is kept before a yes | Your browser sends no activity, and the server refuses it. Security logs and the human check on forms and Neo are separate |
| In California and unknown regions, no recording or finer detail before a yes | These and sources wait until you press OK or turn on activity or sources. Visit statistics are on |
| Closing the notice is not agreement | Only OK, Allow, or turning an item on counts |
| With visits and activity off, the page sends nothing about the visit | Your choice is saved in your browser and in a cookie until you clear them |
| Monitoring never sends a visitor's IP address to another service automatically | Organization lookups send only a network number or an organization's name |
| Visits are kept 90 days and recordings 30, and links that name a setup expire with it | They're deleted automatically |

## Your choices

| Where you are | Starts |
|---|---|
| The EU, the rest of the EEA, the UK, Switzerland, or a country that can't be told | Off until you allow it. Finer detail also waits for Allow, or for turning on activity or sources |
| California, or a US region that can't be told | Visit statistics and returns are on. Session recordings, sources, and finer detail wait until you press OK or turn on activity or sources |
| Elsewhere | On until you turn it off |

Open [your privacy choices](https://neon1.tech/#privacy-settings), also linked from the foot of a page. Of the **essential** parts, **security** (security logs) and **privacy** (your privacy choices, kept until you clear them) stay on. You can switch off **sessions** (staying signed in to 1NEON, up to 30 days; off, only until you close the browser) and **preferences** (your display settings; off, saved ones are cleared and picks last only in that tab). Each **optional** switch works on its own:

- **Visits**, the visit statistics. With it off and activity on, the visit is recorded but not counted.
- **Activity**, the session recordings, which still show pages and clicks, with typing masked.
- **Sources**, which covers the site or campaign you came from, your device and browser, including language, time zone, and screen, your IP address, and rough area. Off keeps them out of visit records. A recording still shows your window size.
- **Returns**, which recognizes a return visit. Off removes the random ID. Pages in one tab are still grouped as one visit.

With visits and activity both off, the page sends nothing about your visit. If you turned off pages and actions before, all four optional switches stay off. Turning something off stops new records. Earlier ones expire on the schedule above, or sooner [if you ask](https://neon1.tech/knowledge/policies/privacy/#getting-a-copy-or-deleting). Security logs stay on. Your choices are saved for up to 400 days. neon1 doesn't change them for a Global Privacy Control or Do Not Track signal.

## Connect this browser

Where your privacy choices show **connect this browser**, you can tell neon1 which visits are yours. Enter your email. neon1 sends a 6-digit code, good for 10 minutes, and entering it links that browser's visits from then on to your email address while **returns** is on. Your earlier visits aren't linked, and your visits still count in neon1's totals. neon1's own browsers are left out of them.

neon1 keeps the email, a name for the browser such as "Safari on iPhone", and the date for up to 400 days. **Turn off** in the same place deletes them, and past visits can no longer be matched to you. If you clear your cookies first, email [privacy@neon1.tech](mailto:privacy@neon1.tech) to have them deleted sooner. A record of the code email stays with neon1's mail, and a one-way code of your address limits repeat requests for 7 days.

## Organizations and people

A business's own network can show which organization a visit came from. A home, mobile, VPN, or hosting network leads only to its provider. Neither leads to a person.

## Who sees it, and security evidence

neon1 runs this on its own AWS account in the United States, with no analytics or advertising tool from another company. Only neon1's owner has access to the records. They aren't sold or used for advertising.

If requests look like an attack, neon1 may keep that incident's times, addresses, and requests for up to a year, and report them to the network they came from. Nothing is reported automatically.

## Outside services

| Service | What it receives | When |
|---|---|---|
| Amazon Web Services | The records, which it stores and serves | Always |
| Wikidata and GLEIF | A network number or an organization's name | To work out an organization |
| IPinfo, ARIN, AbuseIPDB, and similar | An IP address | When neon1 looks one up to protect the site |
| The network an attack came from | The times, addresses, and requests involved | When neon1 reports it |
| Cloudflare Turnstile | Your IP address and browser details, to tell a person from a script | While you fill in the 1NEON sign-up form |
