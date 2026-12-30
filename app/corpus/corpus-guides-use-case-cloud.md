# Cloud, DevOps, and AI (https://neon1.tech/knowledge/guides/use-case-cloud/)

When outside cloud, DevOps, or AI help is worth it, and what you get.

**Summary**

- For cloud design, infrastructure as code, migrations, and AI applications that need a review or a builder.
- The work happens in your repositories and change process. Your team keeps ownership and on-call.
- If a managed platform or existing product does the job for less, neon1 recommends that.

## When it's worth doing

- A launch, migration, or major change needs an independent review or a rollback plan.
- An architecture or cost decision is coming, such as a renewal, a new region, or a platform choice.
- Infrastructure built by hand should move to infrastructure as code, or existing code needs cleaning up.
- A customer requirement, such as a security questionnaire or data residency, lands outside the team's main work.
- An AI feature has to answer from your own data, respect who may see what, cite its sources, and be evaluated before people rely on it.

## What neon1 does

- **Architecture and foundations.** Account structure, identity, networking, and guardrails, reviewed against the [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html).
- **Infrastructure as code.** Terraform for new resources, and imports of existing ones, so changes are reviewed and environments can be rebuilt.
- **Delivery.** CI/CD with short-lived credentials, checks before deploy, a verifiable live version, and a tested rollback.
- **Migrations.** Sizing from measured use, seeded data, a cutover with a fallback, and reconciliation afterward.
- **Reliability and cost.** Observability, backup and restore tests, budgets, and a review of what the bill pays for.
- **AI applications.** Retrieval over approved sources, permission checks before retrieval, citations, and an evaluation set that includes questions the system should refuse.

## What you get

Depending on scope:

- Written findings and options.
- Reviewed changes in your repositories.
- Test and evaluation results.
- Rollback and recovery procedures.
- A handover to the engineers who'll run it.

## How it fits your team

The work happens in your repositories, under your conventions and change process, with the team's acceptance agreed up front. The team keeps ownership and on-call.

## Right-sized choices

- **An existing product.** When a managed platform or an existing AI product meets the need at lower cost, neon1 recommends it.
- **Larger migrations.** They run in parts you approve one at a time.
- **AI work.** It includes evaluation, access control, and a named human owner before it ships.

[Book a call](https://neon1.tech/knowledge/engagement/contact/) with the system, the decision or change ahead, and how your team will judge the result.
