# Visit monitoring with a choice (https://neon1.tech/knowledge/case-studies/neon1-visit-monitoring/)

Monitoring neon1 wrote itself, with a choice for each kind of record.

*neon1 · privacy*

neon1 as its own client, 2026

**4 choices** each on or off by itself

| | In short |
|---|---|
| **Needs** | Understand how public pages are used, with a way to turn it off. |
| **Execute** | neon1's own collector, checked in the page and again on the server. |
| **Observe** | Live on the public website. |
| **Normalize** | Records expire on their own. |

A project in [how neon1 runs itself](https://neon1.tech/knowledge/case-studies/neon1-runs-itself/). neon1 is the client.

## Needs

- See how public pages are used and find problems.
- A separate choice for visits, activity, sources, and returns.
- No outside analytics.
- Typed and pasted words left out.
- Session recordings kept 30 days, and other records 90.

## Execute

neon1 wrote [its own monitoring](https://neon1.tech/knowledge/company/architecture/#recording-a-visit) on AWS.

- The page checks the visitor's choice, and the server checks it again before keeping anything.
- It starts on, and anyone can turn it off. Where the law calls for it, it starts off and asks first.
- Once someone types, pastes, or chooses a file, the recording keeps no words.
- Records expire on their own.

## Observe

Monitoring is live on the public website. Anyone can change their choices in [privacy settings](https://neon1.tech/#privacy-settings).

## Normalize

[How neon1 monitors and records activity](https://neon1.tech/knowledge/company/monitoring/) says what is recorded, for how long, and how to turn it off.
