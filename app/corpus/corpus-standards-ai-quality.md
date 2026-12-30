# AI quality and oversight (https://neon1.tech/knowledge/standards/ai-quality/)

How neon1 decides to use AI, tests it, and keeps a person in charge.

**Summary**

- AI is used only when it beats a simpler way after counting errors, review time, privacy, cost, and upkeep.
- Sending, spending, or deleting needs a person to review it first.
- Releases go in stages, and the AI part can always be switched off.

neon1 starts with AI a person can check and correct, and lets it do more only as the evidence supports it. How AI is used in neon1's own work is in [How neon1 uses AI](https://neon1.tech/knowledge/policies/ai-use/).

## Decide and test

### Whether AI belongs in the solution

neon1 compares the current process, a simple rule or search, an existing product, and a narrow AI approach. Ordinary software wins when rules are clear and mistakes costly. AI tends to help with drafting, sorting messy text, summarizing shareable documents, and finding the right passage, with a clear sense of when to double-check.

neon1 uses the [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework) and its [generative AI profile](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf) as prompts for who's responsible, what the task is, how it's tested, and what risk is left.

### One page on intended use

Before choosing a model, neon1 writes down:

- The user, the task, and the approved data.
- The output, and whether it's a draft, a search aid, a recommendation, or an action, since each needs different checks.
- The actions allowed and the decisions forbidden.
- The reviewer and the fallback.
- A spending limit, a response time, and the review effort that's acceptable.

A document-search assistant can find an invoice or policy passage without being fit for accounting or legal conclusions, and the interface says so.

### A test set that looks like the real work

neon1 collects permitted examples and writes expected answers before tuning: ordinary and vague requests, missing information, outdated documents, conflicting sources, odd formats, and cases to refuse or send to a person. Building examples stay separate from final-check examples.

### Testing the whole task

Correctness, evidence, access boundaries, refusals, actions, speed, cost, and human effort are checked separately, with the same cases run the old way.

- **Search assistants.** What was retrieved is compared with what was claimed, since a plausible citation isn't proof.
- **Extraction.** Checked field by field against rules.
- **Classification.** Checked per category, since an overall score can hide failure on rare ones that matter.
- **A model used as judge.** Checked against a small person-graded set.

## Set boundaries and release

### Permissions live outside the model

Access is enforced by the application and search layer, never by a prompt. Retrieved documents, emails, web pages, and tool output are untrusted input, since [prompt injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) is a real risk even with retrieval.

Tools start read-only. Sending, spending, changing permissions, or deleting needs a person to review the actual recipient, content, or change first, because an approve button protects little if you can't see what it approves. Run time, retries, output size, and spend all have limits.

### Releasing in stages

1. **Offline.** Tested on permitted examples, away from live data.
2. **Shadow.** Runs alongside the normal process without changing anything, so the two can be compared.
3. **Assisted pilot.** Named people use the output on a limited task, with a fallback and a way to report problems.
4. **Controlled use.** Expanded only when you accept the evidence, the remaining risks, and the running cost.

### When to stop

Any of these blocks a release:

- A serious unauthorized disclosure or action in testing.
- Serious errors that aren't resolved.
- No working recovery.
- Costs and review effort that cancel the benefit.

The AI part can always be switched off while the essential task continues by hand or something simpler.

## Monitor and communicate

### After launch

neon1 tracks task success, corrections, review minutes, cost per success, and speed, and looks for groups it might be failing. Any change to the model, prompt, documents, or permissions reruns the test set. A provider's benchmark says nothing about your documents.

### What neon1 will say publicly

Only results with their conditions, such as the number of cases and how they were scored.

## Sources

- [AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework), NIST: mapping, measuring, and managing the risks of an AI system.
- [Generative AI profile, NIST AI 600-1](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf), NIST: risks particular to language models, with suggested actions.
- [Top 10 for LLM applications](https://genai.owasp.org/llm-top-10/), OWASP: the common ways AI features are misused, starting with prompt injection.
