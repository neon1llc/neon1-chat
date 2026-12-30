# How neon1 runs itself (https://neon1.tech/knowledge/case-studies/neon1-runs-itself/)

neon1 is its own client: the website, portal, assistant, and operations it runs on.

*neon1 · operations*

neon1 as its own client, 2026

**written once** · read everywhere

| | In short |
|---|---|
| **Needs** | One business, many places for its words, work, and records. |
| **Execute** | One source for public words, a client portal, infrastructure as code, and dev before live. |
| **Observe** | The website, 1NEON, and Neo are live. |
| **Normalize** | neon1 runs it. |

neon1 is the client in this study. It is work neon1 did for itself.

## Needs

neon1 needed a public website, answers for visitors, a place for client work, and one view of its own operations. The same facts appear in many of those places, and they have to agree. Changes have to be tried before anyone depends on them.

## Execute

- **One source for public words.** The website, the Knowledge Center, its PDFs, and Neo read [the same files](https://neon1.tech/knowledge/company/architecture/#one-source-for-every-word).
- **A portal for client work.** [1NEON holds projects, approvals, and invoices](https://neon1.tech/knowledge/case-studies/neon1-client-portal/).
- **Infrastructure as code.** It runs on [AWS](https://neon1.tech/knowledge/company/architecture/#the-whole-picture), defined in Terraform.
- **Dev before live.** A change is [tried on dev](https://neon1.tech/knowledge/company/architecture/#trying-a-change-on-dev-first), then [shipped](https://neon1.tech/knowledge/company/architecture/#how-a-change-ships).
- **Sign-in without passwords.** [One account](https://neon1.tech/knowledge/case-studies/neon1-sign-in/) for 1NEON and bright.
- **Monitoring with a choice.** neon1 wrote its own [visit monitoring](https://neon1.tech/knowledge/case-studies/neon1-visit-monitoring/). Visitors choose what it records.
- **Recovery, tested.** [Targets and a timed restore](https://neon1.tech/knowledge/case-studies/neon1-recovery/) for client records.
- **One view of the business.** A private portal brings visitors, money, and work boards together.

![Visitors in neon1's private portal, with made-up data](../../images/admin-visitors.png "Visitors. Made-up data.")
![Work boards in neon1's private portal, with made-up data](../../images/admin-boards.png "Boards. Made-up data.")
![Money in neon1's private portal, with made-up data](../../images/admin-money.png "Money. Made-up data.")

## Observe

The website, the [Knowledge Center](https://neon1.tech/knowledge/), [1NEON](https://neon1.tech/1NEON/), and [Neo](https://neon1.tech/knowledge/company/architecture/#asking-neo) are live. A public fact is changed in one file. Releases carry version numbers and changelogs you can read in public, such as the [website's](https://github.com/neon1llc/neon1-site/blob/main/CHANGELOG.md).

## Normalize

There is no handover: neon1 keeps running it. See [how neon1 is built](https://neon1.tech/knowledge/company/architecture/), the [privacy and data policy](https://neon1.tech/knowledge/policies/privacy/), and the public code on [GitHub](https://github.com/neon1llc).
