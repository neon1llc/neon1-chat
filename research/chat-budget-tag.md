# Neo budget role-tag finding

At `origin/main` (`3647529`), `infra/main.tf` filters the monthly budget on the `Amazon Bedrock` service. It does not use the Lambda execution role's IAM principal tags, so spend from model calls billed outside that service can be omitted. The later `fix/neo-budget-filter` branch replaces that with `UnblendedCost` and an AND filter for `iamPrincipal/Project=neon1-chat` and `iamPrincipal/Environment=prod`; it does not assign those tags to the role in this repository.

A read-only AWS check must confirm:

- The deployed `neon1-chat-prod` Lambda execution role is the expected role and its IAM role tags are `Project=neon1-chat` and `Environment=prod` (or identify which owning stack assigns them).
- Both IAM principal cost-allocation tag keys are active in the payer/standalone billing account. Check that Cost Explorer has refreshed after activation; AWS notes tag and cost visibility can lag by up to 24 hours.
- The deployed monthly budget has the intended `UnblendedCost` AND filter on those exact `iamPrincipal/` keys and values, and its notifications remain configured.
- Cost Explorer or CUR 2.0 shows representative production Bedrock usage, including Marketplace-billed model usage where present, attributed to both values. If usage is absent, distinguish no usage from missing/inactive attribution before treating the filter as verified.

Use only read operations (`iam:GetRole`, `iam:ListRoleTags`, Budgets `DescribeBudgets`, and Cost Explorer/CUR read access). Do not apply Terraform or change tags, budget settings, or billing configuration. AWS references: [IAM principal cost allocation](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/iam-principal-cost-allocation.html) and [Bedrock IAM principal attribution](https://docs.aws.amazon.com/bedrock/latest/userguide/cost-mgmt-iam-principal-tracking.html).
