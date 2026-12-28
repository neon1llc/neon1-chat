# DeployOps (https://neon1.tech/knowledge/products/deploy-ops/)

Deploy pipelines with checks, approvals, and rollback.

*Public · v0.15.1 · local developer preview, not production-supported*

**Deploy pipelines with checks, approvals, and rollback.** The code is on [GitHub](https://github.com/neon1llc/deploy-ops) under the Apache-2.0 license.

- **Who it's for:** small technical teams that deploy by hand, or whose pipelines grew piece by piece.
- **What it does:** builds, deploys, releases only the app when only the app changed, promotes between stages, runs an HTTP check, and rolls back.

## What's been run

- **On your machine:** build, deploy, app-only release, promotion, and an HTTP check, end to end in the demo and in CI.
- **AWS:** CloudFormation, and delivery to an existing ECS Fargate service.
- **Azure:** Bicep and ARM provisioning, and a Container Apps image update.

## Try the demo

The demo needs Python 3.11 or later and no cloud account. From a clone:

```sh
python3 -m venv .venv && source .venv/bin/activate && python -m pip install -r requirements-dev.txt -e .
deploy-ops demo ../deploy-ops-demo
```

## Next step

The [README](https://github.com/neon1llc/deploy-ops#readme) lists what each target supports. For a production pipeline with the tools you already use, [contact neon1](../engagement/contact.md).
