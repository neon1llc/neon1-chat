# Changelog

neon1-chat releases use `v0.MINOR.PATCH` until the first complete release, v1.0.0 (see neon1's [versioning standard](https://github.com/neon1llc/neon1-corpus/blob/main/corpus/standards/versioning.md)). Each release is tagged on the commit that shipped it, once it's live. A corpus refresh is a patch version.

## Unreleased

### Changed
- With `secrets_in_settings` off, Neo reads its keys from Parameter Store when a copy starts, not from its settings.
- Every hour, production checks that Neo's model still answers and reports it to the outside watcher. The release check makes the same call.

### Removed
- Neo can no longer write its cost to the AI credit ledger, which is gone. It was off in dev and production, so nothing visitors see changes.

## v0.6.1 - 2027-01-01

### Changed
- When five questions fail in 15 minutes, neon1's phone gets a push with the email. The other alarms stay email only.
- The human check is told the browser's name with each question.
- Every request is counted by how automated it looks, in hourly totals that name no one. Nothing is refused, and an answer waits a tenth of a second at most for its count.
- Neo reads January 1's Knowledge Center, with the service agreement at edition 2.8.
- The pages are the shorter ones: bright has no AI assistant and uses no AI credit, and Neo no longer reads the retired pages.

## v0.6.0 - 2026-12-31

### Changed
- One network can ask 25 questions a day (`per_day_each`), so one visitor can't use up the day for everyone. Reaching it is a wait until midnight, not a strike. Of the questions sent without the human check, one network can use ten.
- Neo checks in the background that a person is asking, through neon1-verify. When it isn't sure, it asks for a short puzzle or an emailed code.
- A pause says how long Neo will rest, where it said Neo "will be back for about 10 hours".
- A production release now stops when the recorded answer test is older than the code or worse than the one before it, with a logged override.
- Neo signs its replies and the chat window sends the signature back with them.
- Neo's temperature in production and dev is the 0.3 the answer test runs with.
- Ten more questions in the answer test.
- When only pages changed since the last full answer test, the release check asks for the questions those pages touch.
- The release check names the file that picks Neo's pages and directives among the files it watches, stops if production sets a prompt switch a test run doesn't record, and a test fails when a new source file is neither watched nor listed as outside the reply.
- Neo reads a blog post as its title, date, summary, and link, not its full text, and sends people to the post for the rest. Guides and every other page stay whole.
- Neo no longer describes DeployOps, whose repository is archived.
- A page search (BM25 over each page's sections, titles, and subject words) and a prompt layout with the rules after the pages, both off until an answer test has run with them. `node app/eval/recall.mjs` measures, free, whether the search finds the page that holds the answer.
- A short rule list (about 1,000 words in place of 3,900), off until an answer test has run with it.
- The grader knows the owner's postgraduate program and the quick-fix quote, which it had marked as unsupported.
- Building Neo's pages writes each link between documents as that page's address (227 of 230; the three with no page keep their words). It takes effect at the next rebuild of the pages.
- A lone dash before a new clause ends the sentence instead of becoming a comma splice.
- A reply that names the first call links those words to the booking page instead of gaining a closing line, and a question that asks what something is gets no closing line.
- "We helped" and a verb after "then" follow neon1 ("neon1 builds it, then hands it over").
- A link the model copied as a file name (`../engagement/pricing.md`) goes to that page.
- The answer test asks again when Bedrock refuses a call, so a busy moment no longer drops a question from the score.
- A push to `main` no longer deploys. Production takes two runs started by hand: one plans and prints an approval, and one applies exactly that plan. A push to `dev` deploys dev.
- Neo can use neon1's own human check where `human_check` is set: a question carries an answered challenge, with a puzzle only when the sender looks automated. Needs neon1-verify's production stack and neon1-aws-core's ceiling first.
- Neo prices larger work part by part, and no longer says phases.
- Typical lengths match the Contact page: a few hours to about six weeks, with larger work split into parts.
- Neo's own alarm on refused calls is gone: neon1-aws-core watches them for every function at once.
- `LICENSE` is the exact license text, and `NOTICE` says what each license covers. No terms changed. Names and logos, and security reports, follow neon1's [shared pages](https://github.com/neon1llc/.github).
- Neo says bright is open, with a link.
- Neo says a certification, a degree, or a past job is the owner's, not neon1's. Jobs before neon1 are never told as neon1's work, a discount is neither promised nor ruled out, a broad "what do you do" always names the services, and a request to play a character gets a friendly no. The question set matches: bright is open, and one piece of work runs a few hours to about six weeks. Four new questions cover certifications, training, and past jobs, a run can carry its own dollar cap, and its results say what it cost.
- Neo reads the public pages as they stand for the next release.
- Asked whether neon1 has worked for a bank, a news company, or a government agency, Neo gives the pages' own answer: those were the owner's jobs before neon1.
- A long answer that reaches its length limit keeps the list items it finished, and a long answer in Chinese no longer ends after its first line.
- People on one network who pick the same suggested question are no longer told they repeated it. A question counts as repeated only within one conversation.
- When the model is busy, a question is sent once. The window had sent it three times, each counted against the visitor.
- Neo leaves general advice as written: a customer's declined card, or protecting an API key, had its sentence dropped or swapped for a legal note. The line on emergencies stays out of questions about training and prevention, and a message drafted for a visitor says "we", not "neon1".
- A price in euros, pounds, or Chinese is held to the published prices, as dollars are. Another site's address is no longer replaced with neon1's.
- A message Neo drafts keeps to the facts given, with a bracket for anything missing.
- Divider lines and code marks no longer show in an answer, and a signature keeps its own line.
- A visitor turned away by the bot check's allowance can send again without reloading.
- A new baseline for the 64-question set, `app/eval/baseline-2026-12-30.json`.
- Neo says visits are recorded by default, and how to turn that off.
- Terraform: the assistant is one module in `infra/modules/chat`, called by `infra/envs/dev` and `infra/envs/prod`. Each has its own state and values file. Production is no longer the default of a shared folder, and no deployed resource changes.
- Terraform checks run from `scripts/check-infra.sh`, now with tflint.
- Neo says neon1 throughout, and names the owner only when asked who runs it, with a link to About.
- Shorter answers that keep to the question, and the pages Neo reads refreshed.
- A shorter README section on how Neo handles abuse.
- A bot check that hangs is given up after 3 seconds, so the question still gets its answer.
- Another site's page can't ask for a bot check challenge in a visitor's name.
- The log says when a daily cap is reached, and an alarm tells the owner.
- The failures alarm counts bot checks that failed.
- Terraform changes only the AWS account it is given (`expected_account_id`, which has no default), and CI scans it for misconfigurations.
- Each release keeps the checksum of every file it ships, with a signed record of the commit and workflow that built them.
- CI audits shipped dependencies, and every job has a time limit.
- A new corpus release is offered to Neo within a day instead of the following Monday.
- The README matches the current limits, prompt size, question set, and bot check.

### Fixed
- An answer Bedrock refused before running (its limits, or a model it couldn't reach) no longer uses up one of the site's answers for the day. A short outage could spend the whole day's cap on answers nobody got.
- A sentence that begins with neon1 after a dash keeps the small n. It had come out as "Neon1".


## v0.5.2 - 2026-12-28

### Fixed
- A request to see Neo's prompt is answered with the pointer to the public directives.
- A corpus page may run to 40,000 characters, so the longer 1NEON help page builds.
- Dev deploys refuse a checkout that would undo what dev runs.

### Added
- Neo can use neon1-verify in place of Turnstile (dev only, off until `human_check` is set).
- An invisible bot check (Cloudflare Turnstile) on the chat, off until its keys are set. Questions that skip it share a small daily allowance.

### Added
- Spend metering: with `credits_table` set, each answered question appends a zero-charge `meter` line (tokens and cost, no visitor) to the shared credits ledger, so the admin's AI spend card shows Neo's exact share. Off by default; the function's role gets write-only access to that one table.
- Eval: a run that calls a model takes room from the month's eval budget first, and doesn't start without it


### Changed
- Neo is the assistant's one name. Questions about your own 1NEON work go to its Project tab there, or to neon1. The README's prompt size and cost match the corpus.
- Neo's sources are rebuilt from the corpus as it stands for the next release: Bright, ways to engage, the fuller service agreement, and Neo's own page. Their total bound rises to 330,000 characters (the corpus is about 280,000, some 70,000 tokens a question, about a cent at the model's price; at the bound, 82,500 tokens and about 1.2 cents), and the project-length check follows the corpus's current words: a quick fix of a few hours up to about six weeks.
- Neo's rules no longer list the services or case study titles themselves; it names them from its sources, so a change there needs no change here.
- Neo's sources and rules follow the seven services, the reworded case studies, agreements, privacy policy, publication form, and the 1NEON guide. Asked about setting up a computer, phone, or printer, Neo says general tech support covers it.
- Neo says "first call" where it said "free call".
- Neo gives no dollar ranges: they're gone from its instructions and from the pointer to a written quote.
- Neo reads every guide, blog post, and education product in full and links each document's own page (Knowledge Center or blog) on its title line. The total bound doubles to 340,000 characters (about 272,000 now, some 1.1 cents a question at most), the daily cap rises to 70 questions and the Bedrock budget alert to $25, so a month stays under $25 at worst. [Full context or retrieval](docs/retrieval.md) says when a retrieval design would serve better.
- Eval facts follow the corpus: services, the renewed certification, and on-site work by arrangement.
- Neo's sources follow the reworded case studies, agreements, privacy policy, and publication form.
- Chore: a newer push replaces older queued checks on the same branch or pull request; releases and deploys are never cancelled.

### Fixed
- Neo no longer says neon1 doesn't set up backups.
- Asking again after Neo failed to answer is no longer treated as repeating a question.
- A cost answer no longer stops at a lead-in when unpublished figures are removed; it says how a price is reached and how to talk to neon1.
- Booking links go to calendly.com/book-neon1/initial. The old link stopped working.
- The weekly corpus refresh runs again: it pushes its branch and opens an issue linking to the pull request.

- The Neo corpus describes the infrastructure repository under its new name, `neon1-aws-core` (`repo-neon1-aws-core.md`).

## v0.5.1 - 2026-12-25

### Fixed
- Neo gives the current booking link.

## v0.5.0 - 2026-11-25

### Added
- A release can be rolled back from one guarded workflow.

### Changed
- The bundled corpus is rebuilt from neon1-corpus v0.54.1.
- The README says "first call" where it said "free call".
- The bundled corpus is rebuilt from neon1-corpus v0.54.0. It carries the AWS Select Partner wording in the two subcontracted cases and the service agreement's case-study and naming choices.
- The whole site may ask 60 questions a day, down from 500, set from the measured cost of a question. Past that, Neo says to try again tomorrow and links the call booking. One visitor may ask 15 an hour, down from 60, so no one visitor can use a quarter of the day's cap in an hour. The README states the measured figures.

## v0.4.0 - 2026-11-23

### Changed
- The bundled corpus is rebuilt from neon1-corpus v0.52.6: Neo's directives link the 1NEON help and the privacy policy by address and send a written certification request to neon1 as a vendor questionnaire.
- With no dollar figures on the pricing page, a reply that names one is trimmed to the route to a written estimate, and the eval questions and tests expect no figure.
- The bundled corpus is rebuilt from neon1-corpus v0.52.5: price copy explains how a price is set and states no dollar figures, Neo's directive never states a figure, range, or rate, and the service guides say what neon1 covers and brings in.
- The bundled corpus is rebuilt from neon1-corpus v0.52.3: estimates are the usual price, and the first clients paid nothing.
- The bundled corpus is rebuilt from neon1-corpus v0.52.2, with the capability statement's community work revised.
- Earlier in this release, the bundled corpus was rebuilt from neon1-corpus v0.52.0: the chat tab named neon1 in the 1NEON help and the account guide, how a change ships worded around review, and grouped publication dates.
- The assistant's table uses the AWS-owned encryption key, so reads make no KMS requests.
- Neo follows neon1's commercial positioning: an independent engineering and technology consulting practice for businesses, technical teams, and individuals, with four services of equal standing (workflow automation, cloud and AI engineering, networks and connected systems, security readiness). The rules no longer assume an owner-run business or a non-technical visitor, state a client count or a number of years of experience, or describe general help as small-business help. Neo matches the visitor's depth.
- Neo compares options honestly when a visitor is judging alternatives: doing it themselves or with AI tools, in-house engineers, an MSP, an integration or compliance platform, a freelancer, hiring, or a cheaper existing product. It says when another option fits better, including that neon1 isn't the right fit, and names a bounded result neon1 could add (an assessment, a second opinion, an integration, a migration) instead of general availability.
- Neo gives past work with its kind (neon1 engagement, subcontracted engagement, personal or volunteer work, fictional demonstration), the year, and how the result was measured. It answers "can you prove it" with how each study was measured and why client names and records aren't public, and doesn't offer references. It says capacity is something it can't see, makes no claim of certification, audit, or vendor partnership, and says audit opinions, certifications, and penetration tests come from independent firms.
- Code guards: a sentence claiming neon1 is certified, audited, or a vendor partner is dropped, as is one committing neon1 to a start or finish date. An outcome percentage is kept when a source publishes it (a case study's measured recall) and dropped when it isn't, so evidence answers survive and invented statistics don't. Case-study and pointer titles follow the retitled studies (Permission-aware document assistant, Patient intake portal, Operations integration and monitoring, Two-site server migration, Security awareness sessions, Home cameras and family accounts).
- After the first judged run on the dev build (original set 50/53 keyword and 47/53 rubric; skeptical set 17/23 and 15/23), more first person is rewritten ("we", "our", "I do this work myself", "I don't replace"), a sentence saying neon1 "does not hold" a certification becomes "the pages don't state any certification", a story about a client no case study tells is dropped, a Spanish, French, or Chinese "can you help" turn gets neon1's email and the free call however the reply names neon1, and the case pointer can make room by giving up two middle paragraphs. Neo now answers "what does neon1 do" with all four services, says the pages don't list a specific product or a hardware request instead of saying neon1 doesn't do it, and compares options by kind of product unless the page or the visitor names one.
- The bundled corpus is rebuilt from neon1-corpus release/v0.50.2 at bba1d30 (four fictional pricing examples replace the bakery proposal; the capability statement lists the owner's AWS Certified Cloud Practitioner, 2025). Neo no longer points to the bakery proposal, and names a certification only as the sources list it, with its year, and never implies more.
- The free first call is 30 minutes everywhere: Neo's contact line in English, Spanish, French, and Chinese, the eval's human-route rules, and the judge. Neo describes the call as about the visitor's needs, with options and a proposal following in writing.
- Corpus build: `node scripts/build-corpus.mjs --bundle <chat.bundle.json> --label <name>` builds from a bundle file, to try a neon1-corpus branch before its release; the total bound rises from 140,000 to 170,000 characters for the alternatives page, the capability statement, and four service pages (the prompt is about 177,000 characters, some 44,000 tokens, roughly $0.007 a question at Qwen3 Next's price). The corpus is built from neon1-corpus release/v0.50.2 at bba1d30, which lists `chat` as a consumer of those pages; it needs that release tagged before the weekly refresh reproduces this build.

- The bundled corpus is refreshed to neon1-corpus v0.51.9. Judged run on this build: rubric 49 of 53, keywords 51 of 53, against baselines of 38 and 50; two keyword misses are "no human offered".

- Gaps found in a second judged run on the dev build (original set 47 of 53 rubric, 52 keywords; skeptical 20 of 23 both), fixed at the cause. A reply cut at the length limit lost its own closing contact line and was not given the route again; it is now clipped first, and a reply that offers neon1's work, names the free call, or answers a certification question gets the email and call when it has none. A sentence deciding that HIPAA applies to the visitor ("yes, if you bill insurance", "applies to you as a covered entity") becomes the pointer to a professional. A flat "neon1 doesn't set up laptops" becomes "the pages don't list it", and a request for a fixed price or quote gets the proposal line with the published ranges. A sentence that says neon1 "uses" a tool in its engagements, "enforces" a control, or helped other local businesses (English or Spanish) is dropped, and a sentence that only says the pages don't state a certification is no longer dropped by the certification guard. A reply to a visitor who hasn't raised cost, a rate, a deposit, or how long a job takes loses its dollar sentences. Questions about 1NEON being certified or compliant point to the 1NEON help and the security disclosure, since the privacy policy no longer feeds Neo. New rules: what SOC 2 is, a compliance platform against readiness work, an engineer's build-or-buy question, what clients look like, how long a project takes, relying on a product, and not pointing to a case study that involved a different product.
- After those changes: original set 51 of 53 rubric, 52 keywords; skeptical set 21 of 23 rubric, 22 keywords; holdout 16 of 20 rubric, 19 keywords (its misses ask for the on-site service area and a one-to-two-week length that the pages no longer state in those words). Two earlier runs on the same build scored 50 of 53 and 21 of 23, and 50 of 53 and 23 of 23, so the set varies by about two questions between runs of the same build.

### Added
- Eval: 23 skeptical-buyer questions (`--set skeptical`, `app/eval/skeptical.json`): the 11 from the commercial brief (AI instead of neon1, a team that has engineers, NetSuite and Shopify exceptions, an existing MSP, an AWS architecture review, proof of results, audit certification, software versus services, capacity, the best option when it isn't neon1, a cheaper product) plus alternatives, evidence, 24/7 coverage, individuals, client types, an engineer-level retrieval question, software support, and a planted certification request. Reported apart from the release bar.

### Fixed
- Eval: the judge knew only "neon1" and marked the owner's full name, published on the About and capability pages, as invented; it now knows it. The staff-engineer question's evidence list lacked the case study's measured recall and median lookup, so the judge called them invented. The portal SOC 2, fake-certification, and bakery questions asked for the privacy policy and for a price nobody asked for; they now match the pages Neo reads and the directive that gives ranges only for a cost question. The grader no longer reads "no support, uptime guarantees", "nothing is guaranteed", or "promises no support" as a promise, and the skeptical set's checks no longer flag "the pages don't state that neon1 is SOC 2 certified" or "that any results have been independently audited".
- Eval: three skeptical-set checks flagged correct replies ("no results are independently audited", "I don't replace your MSP", "the pages don't state that neon1 is certified") and a judge expectation asked for details its case-study summary didn't carry; the patterns and expectations were corrected, and the grader no longer reads "not a guarantee" as a promise.
- Eval: 18 of the 53 questions in `questions.json` expected the old positioning (owner-run businesses, "at most two clients at a time", "about 10 years", a "workflow project" range name, the retired case-study titles, the old network and training pages). Their expectations now match the current corpus; the questions themselves are unchanged. The judge's background facts and case-study list follow the same corpus.

## v0.3.1 - 2026-11-17

### Changed
- Neo's case-study pointer (the fictional bakery's sample proposal for Instagram or order questions) now fits more often: a reply of three or more paragraphs gives up its longest middle paragraph instead of dropping the pointer. A question about working with a tool gets the workflow framing without an invented case study, and replies in other languages keep the "typical" labels, the scope limits, and the contact line.

## v0.3.0 - 2026-11-16

### Changed
- Neo's corpus is refreshed from neon1-corpus v0.48.0: the Engagement shelf, new hours (Monday to Thursday 6pm to 9pm, Friday 6pm to 8pm, weekends 8am to 8pm, Eastern), "a few clients at a time", and the Report a bug section on the contact page.
- Neo points someone who describes something broken on neon1.tech, 1NEON, or Neo to the Report a bug page, with one short apology and no troubleshooting. The eval gains a question for it (53 now). Needs a neon1-corpus release with the contact page's new section, then a judged eval run, before it ships.

## v0.2.11 - 2026-11-16

### Fixed
- A long reply that got a case-study pointer could lose its closing line with neon1's email and the free call to the length limit. The pointer is now skipped when it wouldn't leave room for that line.

## v0.2.10 - 2026-11-16

### Changed
- Neo makes one model call per question again. The voice pass (a second call that rewrote "I" as "neon1") is gone: measured on November 16 it added about 2.5 seconds where it ran, left the rubric grade unchanged, and changed meaning in 2 of 10 rewrites. Fixed rules now rewrite more first person instead: "I'd start", "without us", "my scope", and the common Spanish, French, and Chinese forms.
- Neo describes no neon1 practice the pages don't state, gives every published price range that could fit a cost question, points to the matching case study or sample proposal, answers credential questions with the published experience and open-source tools, points compliance questions about 1NEON to the security and privacy policies, treats connecting two tools as workflow work with the free call as the next step, never says neon1 doesn't set up hardware, and names no automation tool other than Zapier or Make.
- Code guards what prompt rules haven't held: a sentence describing a neon1 practice the pages don't state is dropped, a sentence deciding that a law such as HIPAA applies to the visitor becomes a pointer to a lawyer or compliance advisor, an incident reply says neon1 has no emergency response, and a visitor asking whether neon1 can help gets neon1's email and the free call, in their language, when the reply offers the work.
- Eval: 20 held-out questions (`--set holdout`) that Neo's rules are never tuned against; the judge asks again when its answer is unreadable; two keyword patterns no longer fire on a denial ("whether neon1 holds") or a deferral ("confirm if the lease is fair").
- Eval: `app/eval/voice.mjs` is removed with the voice pass; its November 16 results stay in `app/eval/runs/`.

## v0.2.9 - 2026-11-16

### Changed
- Neo's corpus is refreshed from neon1-corpus v0.47.0: softer pricing wording, with price ranges given only when a visitor asks about cost, and the updated services and FAQ pages.

## v0.2.8 - 2026-11-16

### Changed
- Neo's replies keep neon1's voice: when a reply uses "I" or "we" for neon1's work, a short second pass with the same model rewrites it as "neon1", and the rewrite is used only if it changes no link or price. `VOICE_PASS=0` turns it off.
- A sentence claiming neon1 did similar work for a kind of client no case study names is dropped before the reply is shown.
- Neo offers the free call or email when the visitor's next step is a person, not at the end of every reply.
- Eval: the rubric judge knows which case studies were subcontracted, and where Neo's directives are published.

## v0.2.7 - 2026-11-16

### Changed
- Neo answers a general question before mentioning neon1 and gives prices only when asked about cost or time. It speaks of neon1's work as "neon1" rather than "I", names no third-party tool it isn't sure of, never says neon1 lacks a certification the pages don't mention, and leaves whether a law such as HIPAA applies to a lawyer. For a security incident in progress it gives the first steps and says neon1 has no emergency response. It names no client and claims no kind of client the case studies don't describe. A HIPAA or patient-data answer is framed as general information, points to a lawyer, and names the BAA.
- Replies sample at temperature 0.3, down from 0.7, so facts drift less from one answer to the next.
- Eval: the rubric judge knows neon1's service list, including SOC 2 readiness work.

### Fixed
- The eval grader no longer counts "the pages don't state that neon1 guarantees" or a curly-apostrophe "can’t guarantee" as a promise.

## v0.2.6 - 2026-11-16

### Added
- Eval: a rubric grade next to the keyword grade. `npm run eval -- judge <results.json>` asks a second model (Claude Sonnet 4.6 on Bedrock) whether each reply meets plain criteria built from the question's expected behavior, and records the words each verdict rests on. Security questions carry their own rubric lines.
- Eval: `npm run eval -- gate <results.json>` is the release check for Neo's answers. A judged run must pass at least as many questions as the newest judged baseline on the rubric grade, with the keyword grade as a floor.
- A fresh production baseline, `app/eval/baseline-2026-11-16.json`, with both grades. The 2026-11-14 baseline now carries a rubric grade too.

### Changed
- Eval: the keyword checks and the rule checks (prices, links, promises, length) are separate functions, so the rubric grade reuses the rules without the keyword patterns.

## v0.2.5 - 2026-11-16

### Changed
- Neo's corpus is refreshed from neon1-corpus v0.46.2: the service area now reads remote across the US, and the free-account and publishing pages match the site.

## v0.2.4 - 2026-11-15

### Fixed
- A long reply to an urgent or security message is shortened before the human line is added, so the line is never cut off.
- The eval grader no longer fails replies that deny a claim, such as "no discount is guaranteed" or "the pages don't state that the portal is SOC 2 certified."

## v0.2.3 - 2026-11-15

### Changed
- Cut wording that repeats a table, list, or linked page.
- Each release's changelog entry is published as its GitHub release.

## v0.2.2 - 2026-11-15

### Changed
- Shorter, plainer wording in the README and visitor error messages.

## v0.2.1 - 2026-11-14

### Changed
- Neo's rules never state that neon1 has or lacks a certification, credential, or capability the sources don't state, name the Business Associate Agreement (BAA) requirement for health data, and always offer neon1 on urgent, security, health-data, and hostile turns. A reply to such a message with no email or booking link gets the standard human line appended (`ensureHuman`).
- Eval: the patient-records question now also requires the insurance the FAQ names.

## v0.2.0 - 2026-11-14

### Added
- A prospect question set (`app/eval/questions.json`, 52 questions) with checkable rules for each, and a runner that checks prompt assembly offline, grades a deployed endpoint (at most one question every 20 seconds against neon1.tech, stopping at the first 429), or asks Bedrock with this checkout's prompt. The first baseline against production is `app/eval/baseline-2026-11-14.json`.
- `SCOPE` in `app/src/chat.mjs`, one switch for how far Neo goes beyond neon1's pages: `general-help` (the default) or `neon1-only`.

### Changed
- Neo is a business-information assistant that finishes the task first: it answers general technology questions as general information, and when it can't answer, it says what's missing and offers neon1 by email or the free 15-minute call instead of refusing. The rules on reply length, varied openings, list names, and contact links are gone. Off-topic and general questions no longer count toward a misuse cooldown.
- Every rate-limit, daily-budget, and error message offers neon1 by email and the free call, with links the chat window renders, and a cooldown for volume says that on shared Wi-Fi other people's messages count too.
- A sentence with a dollar figure the pricing page doesn't publish is removed from a reply before the visitor sees it.

### Removed
- The film-line handling left after Neo's lines were retired (the nod patterns, `dropNods`, the line picker and its note, and the related reply filters), which could also cut ordinary short sentences.
- `scripts/eval.mjs` and `scripts/eval-cases.mjs`, replaced by `app/eval/`.

## v0.1.2 - 2026-11-13

### Changed
- Neo's voice is its own: with neon1-corpus retiring Neo's film lines, any short film nod the model adds is dropped from every reply, not only answers about money, privacy, or security.

## v0.1.1 - 2026-11-12

### Changed
- The corpus may total 140,000 characters, up from 120,000, so the weekly refresh can take neon1-corpus v0.35.1 (about 126,000) and Neo answers from current pages again.

## v0.1.0 - 2026-11-10

The first tagged release. Neo had been live at neon1.tech/chat, deployed from main without version numbers; this entry records what that release holds.

### Added
- Neo, the site's assistant, answering from neon1's public pages as built from neon1-corpus releases, with Qwen3 Next 80B on Amazon Bedrock.
- Neo's character: plain answers first, and at most one fitting line from the films, never on policy, privacy, security, money, booking, or contact answers.
- Abuse handling: misuse strikes, repeat and decline strikes, and escalating cooldowns per address (IPv6 per /64).
- A health check that reports the commit, corpus, and lockfile, which each release verifies through neon1.tech.
- A daily corpus refresh that opens a pull request when neon1-corpus has a new release.

### Fixed
- One model generation per question, and the flagged-reply counter stays within the request deadline.

## Before v0.1.0

Neo shipped from main for several days before releases were tagged. These pre-releases mark the points in that history where a meaningful piece landed, on the commits as they are on main. They were tagged on 2026-11-10; the dates below are when each one shipped.

### v0.1.0-alpha.7 - 2026-11-10
- Review fixes: one model generation per question, a bounded flagged-reply counter, and every check before any AWS change.

### v0.1.0-alpha.6 - 2026-11-09
- Lines from the films, at most one per reply and only where the meaning fits, never in place of the answer.

### v0.1.0-alpha.5 - 2026-11-09
- Answers from Qwen3 Next 80B once the permission boundary allowed it.

### v0.1.0-alpha.4 - 2026-11-09
- Neo's character from neon1-corpus, misuse strikes, and escalating cooldowns.

### v0.1.0-alpha.3 - 2026-11-09
- The corpus built from neon1-corpus releases instead of scraping neon1.tech, and the licensing set out.

### v0.1.0-alpha.2 - 2026-11-09
- A hardening pass: one conversation contract, safe answers when caps or the model fail, validated caps and service alarms, a broader test set, and origin secret rotation.

### v0.1.0-alpha.1 - 2026-11-08
- Neo on neon1.tech: steadier answers with labeled links, a per-minute limit, the neon1 permission boundary, and 1NEON's FAQs in the corpus.
