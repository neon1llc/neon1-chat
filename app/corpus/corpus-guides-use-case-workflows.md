# Workflow automation (https://neon1.tech/knowledge/guides/use-case-workflows/)

How to tell when automation is worth it, and what neon1 does and hands over.

**Summary**

- Worth doing when systems disagree, a sync breaks quietly, or people copy and reconcile data by hand.
- You get the lightest tool that works: a built-in integration first, then a platform, and custom code only for the rest.
- Your systems of record stay in place, and your accounts and data stay yours.

## When it's worth doing

- Two or more systems of record disagree, such as inventory, orders, customers, or invoices, and exceptions are reconciled by hand.
- A vendor sync or script breaks quietly, and nobody owns it.
- Reporting needs data from several systems that don't export cleanly.
- Approvals, reconciliation, or handoffs span teams or tools.
- Documents arrive in volume and need structured extraction with human review.
- A customer-facing or internal application is needed beside the existing stack.

## What neon1 does

- **Integration.** APIs, webhooks, and event-driven sync between CRM, ERP, point-of-sale, accounting, scheduling, and document systems, with identifiers mapped and a clear source of truth for each record.
- **Exception handling.** Retries, idempotency, reconciliation reports, and a queue for anything that needs a person, so failures are visible rather than silent.
- **Custom pieces.** Small services and screens where configuration can't meet the requirement. Larger applications are [custom software](https://neon1.tech/knowledge/guides/use-case-custom-software/).
- **Reporting and visibility.** Data consolidated into dashboards and reports that people use.
- **AI where it earns its place.** Document classification and extraction with review, measured against real samples.

## What you get

- An integration map and data ownership rules.
- A working implementation in your accounts.
- Tests against agreed acceptance criteria, including failure cases.
- Monitoring, and a runbook for each integration.

## What it needs from you

- Admin access to the systems involved.
- Vendor API terms and limits.
- A person who knows the process.
- Sample data that shows the exceptions as well as the normal case.

## The lightest tool that works

The work starts with what you already own, then takes the lightest tool that covers the need:

- **Native integration or marketplace app.**
- **Integration platform,** such as n8n, Zapier, or Make, which neon1 recommends and can set up.
- **A documented manual step,** where volume is low and it costs less than software.
- **Custom code** for the rest.

Your working systems of record stay in place, and your accounts and data stay yours. Vendor API limits and data quality shape the design, so discovery checks both before the estimate is set.

[Book a call](https://neon1.tech/knowledge/engagement/contact/) with the systems involved and where the process breaks.
