# Keep cloud bills from surprising you (https://neon1.tech/knowledge/guides/cloud-bills/)

Budgets, alerts, and a monthly check that catch runaway cloud and AI spend before the invoice does, on AWS, Azure, or Google Cloud.

**The short version**

- Set a monthly budget with alerts at half, most, and all of it, and turn on anomaly alerts.
- Tag what each thing is for, and look at the bill monthly for anything nobody owns. [See the checklist](#check-it-monthly).

Cloud and AI services bill by use, so a forgotten test server or a looping script costs money every hour until someone notices. These steps make sure someone notices.

## Set up once

- [ ] **A budget with alerts.** Set a monthly amount and email alerts at 50%, 80%, and 100%, plus one on the forecast. Send them to two people.
- [ ] **Anomaly alerts.** AWS, Azure, and Google Cloud each flag spend that jumps compared with your usual pattern.
- [ ] **Tags or labels** on everything: what it's for, who owns it, and whether it's production or test.
- [ ] **Limits on AI and API keys.** Set a spending cap or quota where the provider allows it, and use a separate key per app.
- [ ] **An owner for the bill.** One person reads it monthly and can turn things off.

> [!tip]
> A budget alert doesn't stop spending by itself. For a hard stop, add an automated action, such as removing permissions or stopping test machines, when the budget is reached.

## Check it monthly

- [ ] Total against last month, and the top five services by cost
- [ ] Anything untagged, or tagged to someone who has left
- [ ] Test machines, databases, and disks nobody has used in 30 days
- [ ] Old snapshots and backups past their keep date
- [ ] Data transfer costs, which grow quietly
- [ ] Steady workloads that could use a commitment discount

## When the bill jumps

1. Open the cost explorer and group by service, then by tag, for the last few days.
2. Find what started and who started it.
3. Stop it, or limit it, before working out why.
4. If a key leaked, revoke it at once and check the account for anything else it created.

## Sources

- [Cost optimization pillar](https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html), AWS Well-Architected Framework: ownership, tagging, and reviewing spend.
- [Managing your costs with AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html), AWS: budget alerts and actions.
- [Create and manage budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets), Microsoft Azure: the same on Azure.
- [Create, edit, or delete budgets and budget alerts](https://cloud.google.com/billing/docs/how-to/budgets), Google Cloud: the same on Google Cloud.
- [FinOps Framework](https://www.finops.org/framework/), FinOps Foundation: the practice of shared ownership of cloud cost.
