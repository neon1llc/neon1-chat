# AWS CLIP (https://neon1.tech/knowledge/products/aws-clip/)

Account guards and approval checks around the AWS CLI, for people with several AWS profiles.

**Summary**

- See which account you're in, and confirm before a risky command runs.
- It's a safety prompt, not access control. IAM still decides what's allowed.
- Public under the MIT license.

*Public · v0.2.1*

**AWS CLI Plus.** Account guards and approval checks around the AWS CLI, which still handles sign-in, credentials, requests, and output.

- **Available now:** the [code](https://github.com/neon1llc/aws-clip) is public under the MIT license. Install with `go install` or a macOS or Linux binary from the releases page. Commands may change before v1.0.
- **Who it helps:** people with several AWS profiles who want to see which account they're in and confirm before anything risky runs.

## What it does

- **Shows where you are.** It reports the profile, Region, and the account and role AWS says you're signed in as, and it never prints credential values.
- **Asks before risky commands.** Before a command runs, it shows the target profile and Region, the service and operation, and how its policy rules classify it. Previews list option names and leave argument values out, because they can hold sensitive data. Anything that isn't a known read, or that returns credentials or secrets, needs your confirmation.
- **Guards production accounts.** Bind a profile to the account it must resolve to. If it resolves to a different one, the command is refused, and a confirmation can't override that.

For example, `aws-clip --profile production exec -- ec2 terminate-instances ...` shows the target and `ec2:terminate-instances`, then waits for a yes. If the profile is bound to one account and resolves to another, it stops.

## Before you rely on it

- **AWS output comes through as is.** Protect it as you would plain AWS CLI output, since it can hold sensitive data.
- **A single command checks the account** only when the profile is bound to one, a policy lists allowed accounts, or you pass `--approve-account`. Reviewed workflows always check.

## Next step

Install steps and every safety limit are in the [README](https://github.com/neon1llc/aws-clip/blob/v0.2.1/README.md).
