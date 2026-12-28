# Terraform for neon1.tech on AWS: the repository README, written for developers (https://github.com/neon1llc/neon1-aws-core)

# neon1-aws-core

Terraform for neon1's AWS account.

## The repository's two halves

neon1-aws-core holds the AWS foundations: the account, DNS, GitHub access, the shared site distributions and Terraform state. Shared application code (design tokens, UI and portal packages) lives in neon1-app-core. Each app repository owns its own app code and the infrastructure only it uses.

Each folder with a `versions.tf` is a stack. State for each is in `s3://neon1-tfstate/<stack>/terraform.tfstate`.

- `site/` hosts neon1.tech: private S3 origin, CloudFront, the certificate, and the apex and `www` records. See [site/README.md](site/README.md).
- `dns/` holds the zone-wide records no app stack owns: a dated SOA serial, CAA (Amazon only), and the apex mail records for Google Workspace (MX, SPF, DKIM, DMARC, TLS reporting, and BIMI). See [dns/README.md](dns/README.md).
- `catchall/` shows the not-found page on every other `neon1.tech` name through a wildcard record and its own small distribution. It's applied by hand.
- `github/` lets GitHub Actions reach AWS without stored keys. See [github/README.md](github/README.md).
- `backup-account/` makes the second AWS account that keeps copies of production's backups. Applied by hand.
- `account/` holds account-wide guardrails: the CloudTrail audit trail and its locked bucket, the recurring-spend and one-time-fee budgets, the Bedrock spend block, uptime (site and 1NEON API) and cost alerts (sent on by neon1-notify), and the cost anomaly email. It's applied by hand. See [account/README.md](account/README.md).
- `site-dev/` hosts dev.neon1.tech, a private copy of the site with its own bucket, distribution, release store, and sign-in. See [site-dev/README.md](site-dev/README.md).
- `tally/` emails when Tally, the record of timed work on the Mac, has not reported for 12 hours. Applied by hand. See [tally/README.md](tally/README.md).
- `tools/` holds the permission ceilings for short-lived tool machines. It is applied by hand. See [tools/README.md](tools/README.md).

The Route 53 zone for neon1.tech is referenced, not owned. Each stack manages only its own records and leaves the rest alone. Credentials come from the environment (`AWS_PROFILE=neon1` locally, OIDC in CI). No profile is set in providers or backends.

## Checks and deploys

```bash
make check                 # fmt, validate, tflint, trivy, gitleaks
export AWS_PROFILE=neon1
make plan STACK=site       # saves site/tfplan
make apply STACK=site      # applies exactly that plan
```

`make plan` and `make apply` first check that the credentials belong to the expected account, read from `EXPECTED_ACCOUNT` or the untracked `.expected-account` file (12 digits). The providers also refuse any other account through `allowed_account_ids`. CI takes the account from its role ARN.

`make check` uses tflint, trivy, and gitleaks when installed, and their pinned Docker images when not. Without tflint or Docker, lint is skipped locally. Accepted trivy findings and their reasons are in `.trivyignore`.

Pushing to `main` runs the checks, then plans and applies `site` and `dns` with the role from the repository variable `AWS_TERRAFORM_ROLE_ARN`. CI only plans `github`, because that role can't change IAM. Apply `github` by hand, as [github/README.md](github/README.md) describes. A new stack needs a line in the workflow matrix and access in that role's policy.

Changes move through neon1's four [release levels](https://github.com/neon1llc/neon1-corpus/blob/main/corpus/standards/versioning.md#release-levels): Implemented, Verified, Released, and Qualified. Every stack's plan or apply passing and the tag mark Released. I read any plan that replaces or destroys a resource before applying it. Qualified needs a tested recovery, such as restoring neon1.tech from this repository.
