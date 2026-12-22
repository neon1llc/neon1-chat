# Cloud, DevOps, and AI (https://neon1.tech/knowledge/guides/use-case-cloud/)

Cloud architecture, infrastructure as code, delivery, migrations, and AI applications: when it's worth doing, what you get, and what your team keeps.

## When it's worth doing

- A launch, migration, or major change needs an independent review or a rollback plan.
- An architecture or cost decision is coming, such as a renewal, a new region, or a platform choice.
- Infrastructure built by hand should move to infrastructure as code, or existing code needs cleaning up.
- A customer requirement, such as a security questionnaire or data residency, lands outside the team's main work.
- A proof of concept or isolated modernization would distract the team from product commitments.
- An AI feature has to answer from your own data, respect who may see what, cite its sources, and be evaluated before people rely on it.

## What neon1 does

- **Architecture and foundations.** Account structure, identity, networking, and guardrails, reviewed against the [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html).
- **Infrastructure as code.** Terraform for new resources, and imports of existing ones, so changes are reviewed and environments can be rebuilt.
- **Delivery.** CI/CD with short-lived credentials, checks before deploy, a verifiable live version, and a tested rollback.
- **Migrations.** Sizing from measured use, seeded data, a cutover with a fallback, and reconciliation afterward.
- **Reliability and cost.** Observability, backup and restore tests, budgets, and a review of what the bill pays for.
- **AI applications.** Retrieval over approved sources, permission checks before retrieval, citations, and an evaluation set that includes questions the system should refuse. Existing products and plain software are compared first.

## What you get

Depending on scope: written findings and options, reviewed changes in your repositories, test and evaluation results, rollback and recovery procedures, and a handover to the engineers who'll run it.

## How it fits your team

The work happens in your repositories, under your conventions and change process, with the team's acceptance agreed up front. The team keeps ownership and on-call.

## Right-sized choices

When a managed platform or an existing AI product meets the need at lower cost, neon1 recommends it. When the team needs sustained capacity, neon1 helps you weigh a hire against a staffing partner. Larger migrations run in parts you approve one at a time. AI work includes evaluation, access control, and a named human owner before it ships, because an AI demo isn't a production system.

[Book a call](../engagement/contact.md) with the system, the decision or change ahead, and how your team will judge the result.
