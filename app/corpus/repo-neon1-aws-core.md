# Terraform for neon1.tech on AWS: the repository README, written for developers (https://github.com/neon1llc/neon1-aws-core)

# neon1-aws-core

Terraform for neon1's AWS account.

## The repository's two halves

neon1-aws-core holds the AWS foundations: the account, DNS, GitHub access, the shared site distributions and Terraform state. Shared application code (design tokens, UI and portal packages) lives in neon1-app-core. Each app repository owns its own app code and the infrastructure only it uses.

Each folder with a `versions.tf` is a stack. State for each is in `s3://neon1-tfstate/<stack>/terraform.tfstate`.

Production's website and DNS, applied by CI when a version is released:

- `site/` hosts neon1.tech: private S3 origin, CloudFront, the certificate, and the apex and `www` records. See [site/README.md](site/README.md).
- `dns/` holds the zone-wide records no app stack owns: a dated SOA serial, CAA (Amazon only), and the apex mail records for Google Workspace (MX, SPF, DKIM, DMARC, TLS reporting, and BIMI). See [dns/README.md](dns/README.md).

Applied by hand:

- `access-logs/` keeps CloudFront's access logs for 90 days, and lines that show an attack for up to a year. See [access-logs/README.md](access-logs/README.md).
- `account/` holds account-wide guardrails: the CloudTrail audit trail and its locked bucket, the recurring-spend and one-time-fee budgets, the Bedrock spend block, uptime (site and 1NEON API) and cost alerts (sent on by neon1-notify), and the cost anomaly email. See [account/README.md](account/README.md).
- `backup-account/` makes the second AWS account that keeps copies of production's backups.
- `catchall/` shows the not-found page on every other `neon1.tech` name through a wildcard record and its own small distribution.
- `credits-dev/` holds dev's one AI-credit ledger. See [credits-dev/README.md](credits-dev/README.md).
- `dev-guard/` estimates what dev spends and alerts. See [dev-guard/README.md](dev-guard/README.md).
- `edge-dev/` hosts dev.neon1.tech, a private copy of the site with its own bucket, distribution, release store, and sign-in. See [edge-dev/README.md](edge-dev/README.md).
- `github/` lets GitHub Actions reach AWS without stored keys. See [github/README.md](github/README.md).
- `signup-guard-dev/` and `signup-guard-prod/` hold who may not sign up. `make test` fails if the two differ by more than their environment.
- `tally/` emails when Tally, the record of timed work on the Mac, has not reported for 12 hours. See [tally/README.md](tally/README.md).
- `tools/` holds the permission ceilings for short-lived tool machines. See [tools/README.md](tools/README.md).

In every stack, `versions.tf` holds the versions, the state, and the provider, and `variables.tf` and `outputs.tf` hold what goes in and out. A larger stack has one file for each purpose, such as `distribution.tf`, `headers.tf`, and `origins.tf`, and its `main.tf` keeps what those files share.

The Route 53 zone for neon1.tech is referenced, not owned. Each stack manages only its own records and leaves the rest alone. Credentials come from the environment (`AWS_PROFILE=neon1` locally, OIDC in CI). No profile is set in providers or backends.
