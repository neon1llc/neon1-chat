# A portal for client work (https://neon1.tech/knowledge/case-studies/neon1-client-portal/)

One place for a client project, from the first call to handover.

*neon1 · client portal*

neon1 as its own client, 2026

**7 years** · signed records kept unchanged

| | In short |
|---|---|
| **Needs** | Proposals, decisions, files, and invoices in one place. |
| **Execute** | 1NEON, a portal with its own API, no passwords, and payments through Stripe. |
| **Observe** | Live, with a demo anyone can try. |
| **Normalize** | Released from tested code, backed up daily. |

A project in [how neon1 runs itself](https://neon1.tech/knowledge/case-studies/neon1-runs-itself/). neon1 is the client.

## Needs

- One place for a project's proposals, signed decisions, files, invoices, and results.
- Signed decisions, invoices, and payments kept unchanged for 7 years.
- No passwords to keep or lose.
- Card and bank details that never reach neon1.
- A copy of everything, whenever the client's admin wants it.

## Execute

neon1 built [1NEON](https://neon1.tech/1NEON/), a web app with [its own API on AWS](https://neon1.tech/knowledge/company/architecture/#inside-1neon), defined in Terraform.

- Sign-in is an [emailed code or a passkey](https://neon1.tech/knowledge/company/architecture/#signing-in-to-1neon).
- Files go to private storage and are scanned for malware.
- [Invoices are paid](https://neon1.tech/knowledge/company/architecture/#paying-an-invoice) on Stripe's checkout page.
- Signatures, invoices, and payments are also copied to write-protected storage.

## Observe

1NEON is live at [neon1.tech/1NEON](https://neon1.tech/1NEON/). You can [try the demo](https://neon1.tech/1NEON/demo/) with made-up data, or read the [code](https://github.com/neon1llc/neon1-1NEON).

## Normalize

A change is [tried on dev](https://neon1.tech/knowledge/company/architecture/#trying-a-change-on-dev-first) before it [ships](https://neon1.tech/knowledge/company/architecture/#how-a-change-ships). Records and files are backed up every day, with a copy in a separate account.
