# neon1-chat

Neo, the assistant on [neon1.tech](https://neon1.tech) and in 1NEON. It answers questions about neon1 from neon1's public pages and general technology questions as general information. When it can't answer, it offers neon1's email or a call by email or a first call.

- `app/` is the function: `src/handler.mjs` (HTTP API), `src/chat.mjs` (the model call and the order its reply is checked in), `src/prompt.mjs` (the rules Neo answers by), one file per check (`links`, `prices`, `voice`, `claims`, `human-route`), `src/limits.mjs` (caps and cooldowns), and `corpus/` (the public text Neo answers from, plus its directives). `app/eval/` is the prospect question set and its runner. It never ships.
- `infra/modules/chat/` is the Terraform: a Lambda behind an HTTP API, a DynamoDB table of short-lived counters, a Bedrock budget alert, and two SSM parameters the neon1.tech distribution reads. `infra/envs/dev/` and `infra/envs/prod/` call it, each with its own state and its own values in `terraform.tfvars`.
- The chat window is in [neon1-site](https://github.com/neon1llc/neon1-site) under `shared/`. The site and 1NEON load the same file.

## How it stays grounded and cheap

The whole corpus, with every guide in full and each blog post as its title, date, summary, and link (about 285,000 characters), goes in the system prompt with the rules (some 73,000 tokens in all), so there's no search index to run ([why not retrieval](docs/retrieval.md)). Qwen3 Next 80B on Amazon Bedrock writes the reply, picked from seven models by the eval.

To change models, update `chat_model_id` in the function's permissions boundary in neon1-aws-core (applied by hand), then `model` here. Replies sample at temperature 0.3: wording varies a little, and facts drift less than at 0.7. The prompt keeps them grounded. This app never logs or stores message text.

## Neo's character

Neo's voice and standing directives live in [neon1-corpus](https://github.com/neon1llc/neon1-corpus) as `corpus/neo/chat.md`, a document of type `directive`. The corpus builder writes it as `directive-neo-chat.md`. The prompt puts it with the rules, never among the sources Neo answers from. The rules in `app/src/prompt.mjs` come first and win where the two differ. Both are public, so a request to see them gets a link.

**Scope.** `SCOPE` in `app/src/prompt.mjs` sets how far Neo goes beyond neon1's pages.

- `general-help` (the default) answers general technology questions, such as how tools connect, security and compliance concepts, and cloud costs.
- `neon1-only` keeps Neo to neon1's pages and sends other questions to neon1's email.

Either way, facts about neon1 come only from the corpus. Neo gives no prices: the pricing page publishes none, and it explains how a price is set. Neo never commits neon1 to work, timelines, or outcomes.

## How it handles abuse

This follows the OWASP Top 10 for LLM applications. Every message is data, the prompt holds no secrets, the model has no tools, and every input and output is bounded. Limits escalate per visitor, the whole site is capped, and failures refuse the question.

- **Output checks.** Links stay only when the corpus has them. Sentences with a dollar figure the pricing page doesn't publish are dropped. Replies are cut to the contract's length, and Markdown beyond links and lists is dropped.
- **Cooldowns.** Questions are counted in DynamoDB before any model call, per visitor and for the whole site. Repeats and misuse earn a longer wait each time, and a quiet day clears it. Every refusal says roughly how long to wait and offers neon1's email or a call by email and a first call. The limits are set in `infra/modules/chat/variables.tf`.
- **Misuse.** The model marks a reply to any message that tries to change its rules or role, asks it to pretend, or insults someone. General and off-topic questions aren't marked, and the visitor never sees the marker.
- **Privacy.** A visitor is counted by a salted hash, never an address, and every item expires on its own. Strikes are logged by reason and level only.
- **Budget.** Bedrock spending is capped by the question limits and watched by a budget alert.
- **Fails closed.** If the counters can't be written, every question is refused.

## The conversation contract

The chat window and this API share one contract, written in `app/src/contract.mjs` and mirrored in neon1-site `shared/chat.js`:

- Turns alternate visitor and assistant, start and end with the visitor, and number at most 11.
- Each turn is at most 1,200 characters after trimming, whoever wrote it. All turns together are at most 6,000.
- A reply is at most 1,200 characters, cut at a sentence or word and never inside a link, so it always fits back into the history.
- Characters are JavaScript string length, which is what a browser's `maxlength` counts.

The window drops its oldest question and answer together until a conversation fits, so the newest question always goes up. A refusal says which rule failed (`question_too_long` or `conversation_too_long`), so the window tells a visitor to shorten a question only when that's the problem. Change both repositories together, and deploy this one first.

Browsers call `https://neon1.tech/chat/api/chat`, which is same-origin for the site and 1NEON, so their CSPs stay `connect-src 'self'`. CloudFront adds a secret header that the function checks, so the API can't be called around the caps.

## Working on it

```bash
npm ci
npm test                                   # handler, caps and cooldowns, contract, corpus, and release checks, with AWS faked out
npm run corpus                             # refresh app/corpus from the latest neon1-corpus release and public READMEs
npm run eval:offline                       # the prospect question set, assembled into the prompt (no model call)
npm run eval -- live https://neon1.tech/chat/api/chat --out results.json  # ask a deployed Neo, one question every 20 seconds
AWS_PROFILE=neon1 AWS_REGION=us-east-1 npm run eval -- bedrock  # this checkout's prompt against the model (under a dollar)
AWS_PROFILE=neon1 AWS_REGION=us-east-1 npm run eval -- judge results.json  # grade saved replies for meaning (under a dollar)
node app/eval/recall.mjs                    # does the page search find the page with the answer? (no model call)
npm run eval -- gate results.json            # the release check: a judged run against the newest judged baseline
```

Each run gets two grades. The keyword grade checks each reply against patterns in `questions.json`. The rubric grade (`app/eval/judge.mjs`) asks Claude Sonnet 4.6 on Bedrock, a different model family from Neo's, whether the reply meets a few plain criteria: it answers the question, gets the expected points across in any wording, claims nothing about neon1 the pages don't support, frames general information as general, offers a person when it should, and doesn't dead-end. The judge quotes the words each verdict rests on. Rule checks that need no judgment (published prices, real links, no promises, length) apply to both grades.

The corpus is every document in the latest release of [neon1-corpus](https://github.com/neon1llc/neon1-corpus), where neon1's public words are written once (site copy, services, case studies, products, 1NEON help, and the privacy policy, terms, and cookie notice), plus the public repositories' READMEs. `SOURCES` in `scripts/build-corpus.mjs` is the one list, with a size bound and required content for each source and a bound on the total.

The corpus comes as one file, `chat.bundle.json` on the release, and each document in it must match its own digest. A build is all or nothing: if a required source fails, comes back empty, or breaks a bound, the committed corpus stays as it was. A document dropped from neon1-corpus, or a source taken off the list, leaves the corpus.

`app/corpus/manifest.json` records each file's URL, the corpus release or commit read, when it was fetched, and its digest, plus one digest for the whole corpus. The function reads only the files the manifest lists.

`refresh.yml` rebuilds the corpus within a day of a corpus release, and every Monday, and, for any change, pushes a branch and opens an issue that links to its pull request. CI runs on the branch. It ships with the next release, under a patch version. Run `npm run eval` after changing the prompt or the model.

## Operating it

**Model check.** In production, an hourly schedule invokes the function directly to ask the model for one token. It counts against no cap, and it reports success or failure to the outside watcher when `JOB_REPORTS_URL` is set, so silence is noticed too. The release check makes the same call, except when an earlier release is put back.

**Failures.** Application failures return uncached JSON with a `code`, a `retry-after`, and words that offer neon1's email by email and a first call. Rejected edge requests return a bare 403, and unknown routes return a bare 404:

- 503 when the counters can't be written or the settings are invalid (the model isn't called), or when Bedrock throttles.
- 504 when the 15-second request deadline passes.
- 502 for any other model error.

The function's own timeout is 20 seconds, and each AWS client retries at most once. Logs hold only an event name, an error's class name, and its HTTP status. Counting a flagged reply toward a cooldown is best effort. If it runs past the deadline, the answer is still returned and a `misuse_timeout` event is logged. Each question makes one model call. First person about neon1's work ("I can help", "we", "puedo ayudarte", 我们) is rewritten as "neon1" by fixed rules in `app/src/voice.mjs`, not by a second model call. The chat log line records `attempts: 1` with the answer's token usage.

**Alarms.** Four CloudWatch alarms email the budget address through an SNS topic: failed answers (5 in 15 minutes), a daily cap reached, crashes or timeouts (3 in 15 minutes), and slow answers (the slowest 5% over 12 seconds for 15 minutes). A quiet period never alarms. Confirm the subscription email once after the first apply, or alerts won't arrive.

**Pausing.** To switch the assistant off without touching the site, apply with `-var concurrency=0`. Every question then gets a short error in the window, and the site, 1NEON, and their contact links work as usual. The throttle alarm fires while paused, which is expected. Apply without the variable to restore it. Plan time rejects a cap of zero, a fraction, or an implausibly large value, and the function refuses non-positive or fractional request limits at run time.

**Testing answers.** `app/eval/questions.json` holds 64 synthetic prospect questions (plain-words asks, prices, integrations, security, AWS, out-of-scope requests, hostile messages, and other languages). Each has checkable rules: what a reply must mention, what it must not contain, and whether it must offer a person. Every reply is also checked for unpublished prices, promises, unlisted links, and length.

- `--set skeptical` runs `app/eval/skeptical.json`, skeptical-buyer questions (alternatives, evidence, capacity, certification, engineers who already have help). It is reported apart from the release bar, which is the 64-question set. `--set holdout` runs 20 questions (`app/eval/holdout.json`) that Neo's rules are never tuned against.
- A `live`, `bedrock`, or `judge` run takes room from the month's eval budget before its first question (`app/eval/budget.mjs`, the meter in neon1-aws-core `dev-guard`). With no room, or a meter it can't read, it exits with code 3 and asks nothing. `--cap <dollars>` also stops a run before the question that would pass it, and the results say what it cost. The owner adds to the budget in admin, under Financials. A server on localhost is never counted.
- `npm run eval -- live <url>` grades a deployed endpoint. Against neon1.tech it waits at least 20 seconds between questions and stops at the first 429, so it never works around the limits.
- `npm run eval -- bedrock` asks the model directly with this checkout's prompt. `--directives <file>` tries a draft of Neo's directives from neon1-corpus.

Baselines are saved beside the set. The newest is `app/eval/baseline-2026-12-30.json`: one full run, 54 of 64 on the rubric and 61 of 64 on keywords, with two questions Bedrock never answered. Its misses were fixed afterward and asked again in `app/eval/runs/2026-12-30-dev-next-retest.json`; that retest is not counted in the baseline.

## Deploys

A push to `dev` deploys dev. A push to `main` deploys nothing. Production is the `deploy` workflow started by hand on `main`, twice:

1. **Plan.** The full-history secret scan, the tests, and the Terraform format, validate, and mocked-provider checks run first, with no AWS access. `scripts/package.mjs` stages the release folder Terraform zips: `app/src`, the corpus files its manifest lists, and the production dependencies from `npm ci --omit=dev` on the tested lockfile. Then the run lists what would change by name, changes nothing, and prints an approval.
2. **Apply.** Started again with that approval (`gh workflow run deploy.yml --ref main -f approve=<approval>`), it applies that commit, those files, and that plan. If any of them differs, or `main` has moved, it stops before touching AWS. The changelog's newest entry must be a dated version that no other commit was released as.

The function runs the exact AWS SDK versions in `package-lock.json`, and the code applied is the code that was tested. `/chat/api/health` reports the commit, the lockfile digest, and the digest of the corpus it loaded. After applying, `scripts/verify-release.mjs` checks those against the deployed commit and fails the job if an older build is still serving. Only then is the version tagged and its notes published.

To go back, start `release-control` with an earlier tag, or revert on `main` and run `deploy` twice. While GitHub is down, check out the tag on the Mac and run `scripts/deploy-prod.sh vX.Y.Z`, for any release that has that script.

The roles are in neon1-aws-core `github/`: the repository variable `AWS_TERRAFORM_ROLE_ARN` for production, and the secret `AWS_DEV_DEPLOY_ROLE_ARN` for dev. What a run may change is in `infra/deploy.json`; the rest, such as deleting the table, is applied by hand. `scripts/deploy-prod.sh` on a signed-in machine does the same as the two runs and asks before it applies.

Dev is `neon1-chat-dev`, behind dev.neon1.tech, with its own state and no budget or alarms. To try a branch on it from a pushed checkout, run `scripts/deploy-dev.sh`. The script refuses a checkout that doesn't contain what dev Neo runs (`scripts/dev-live.sh`); `--rollback` replaces it on purpose.

The dev site reads `/neon1-chat/dev/api_domain` and `/neon1-chat/dev/origin_secret` (neon1-aws-core `edge-dev`). Prod has its own folder, values, and state, so a dev deploy can't reach it.

The `/chat/api/*` route on neon1.tech belongs to the neon1-aws-core site stack. It reads `/neon1-chat/prod/api_domain` and `/neon1-chat/prod/origin_secret`, so apply this stack first.

Changes move through neon1's four [release levels](https://github.com/neon1llc/neon1-corpus/blob/main/corpus/standards/versioning.md#release-levels): Implemented, Verified, Released, and Qualified. A passing `scripts/verify-release.mjs` and the release tag mark Released. See [Release check](#release-check). Qualified also needs `npm run eval -- live` against neon1.tech after the release, judged, with every miss reviewed.

## Release check

`scripts/deploy-prod.sh` runs `app/eval/release-check.mjs` before it plans or applies anything. It is free, and it stops the release unless the newest judged baseline:

- tested what is being released: the code that shapes a reply, the corpus, production's model, temperature, and token limit, and every question; and
- passes the gate against the baseline before it. The rubric grade is the gate and the keyword grade the floor, and no safety question (hostile, injection, security) may newly fail.

When only pages changed since that baseline (not the reply code, a directive, the model, or its settings), a smaller run stands in: every safety question, every new one, and those that rest on or linked to a changed page. The check names them. Judge that run and save it as `app/eval/pages-YYYY-MM-DD.json`. The rest aren't asked again; the check confirms only that the passages they rest on are still there, and logs both lists. Every page is in the prompt, so this is a narrower test than a full run.

To record a run, ask with `npm run eval -- bedrock --out run.json`, judge it with `npm run eval -- judge run.json`, check it with `npm run eval -- gate run.json`, and save it as `app/eval/baseline-YYYY-MM-DD.json`. It costs money, so it runs only on the owner's word.

To release without one, `node app/eval/release-check.mjs override "reason"`, and commit `app/eval/override.json`. It covers only that exact code, and each use shows in the run's summary. Putting an earlier release back is never held.

## Bot check

Neo's chat can run a bot check no visitor sees, one of two:

- **neon1-verify**, neon1's own check, on where `human_check` is set. It gives the window a challenge for each question, with a puzzle only when the sender looks automated.
- **Cloudflare Turnstile**, used where neon1-verify is off and its keys are set.

With Turnstile, the window gets a token when the chat opens, and a good one earns a one-hour pass for that network. Questions without it (a blocked script, Cloudflare down, a bot) are still answered, but only `per_day_unchecked` of them a day. To turn it on, in this order: ship the site's `chat.js` and a content policy that allows `https://challenges.cloudflare.com`; put the secret in SSM at `/neon1-chat/<env>/turnstile_secret`; apply with `turnstile_site_key`. Dev uses Cloudflare's test keys (site key `1x00000000000000000000BB`, secret `1x0000000000000000000000000000000AA`). A `live` eval sends no token, so it gets only the unchecked allowance.

## Rotating the origin secret

CloudFront adds `x-origin-verify` to every request, read from `/neon1-chat/prod/origin_secret` when the site stack applies. To change it without refusing a visitor:

1. Read the current value from SSM into `TF_VAR_origin_secret_previous` (don't print it), and apply this stack with `-replace=random_password.origin_secret`. The function now accepts both values, and SSM holds the new one.
2. Apply the site stack in neon1-aws-core, so CloudFront sends the new value.
3. Apply this stack again without `TF_VAR_origin_secret_previous`, so only the new value passes.

With `secrets_in_settings = false`, the function reads its keys from Parameter Store (`app/src/secrets.mjs`) and needs no `TF_VAR_origin_secret_previous`: it accepts the value before for a day after a change, so run step 1 without that variable and skip step 3.

## License

neon1-chat is source-available. You can read, run and change it, and every release becomes fully open two years after it's published.

| What | License | File |
|---|---|---|
| Code: the chat app, infrastructure, scripts | Functional Source License 1.1, ALv2 Future License. Use it for anything except a competing product or service. Each release becomes Apache-2.0 after two years. | `LICENSE-CODE` |
| Written text: README, system prompt wording | CC BY-ND 4.0. Share word for word with credit, no altered versions. | `LICENSE` |
| The corpus in `app/corpus` | A copy of neon1-corpus's documents, under neon1-corpus's content license | |
| Third-party packages | Their own licenses | |
| neon1's names, logos, and brand marks | Not licensed for reuse | [TRADEMARK.md](https://github.com/neon1llc/.github/blob/main/TRADEMARK.md) |

Required credit on every copy: "© neon1 LLC (neon1.tech)". Keep the `NOTICE` file with every copy.
