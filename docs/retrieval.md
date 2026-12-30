# Full context or retrieval

Neo sends neon1's whole public corpus with every question, except that a blog post goes as its title, date, summary, and link. This page says why, and when a retrieval design (a vector index that sends only the matching passages) would serve neon1 better.

## Why full context today

- **Nothing is missed.** A question that touches pricing, a guide, and the agreement at once gets all three. Retrieval can miss a passage that uses different words from the question, and a missed passage is an invented or empty answer.
- **It's cheap at neon1's size.** About 267,000 characters, plus the rules, is some 72,000 tokens, about 1.1 cents a question at most at Qwen3 Next's price. Live Neo answered about a dozen questions in December 2026 for about $0.07.
- **Nothing extra to run or keep in step.** No embeddings job, index, or second model. A corpus release is the only update, and the eval tests exactly what visitors get.
- **One model call.** No retrieval step adding latency, or failing on its own.

## When retrieval wins

Switch, or add retrieval in front, when any of these holds:

1. **The corpus passes about 150,000 tokens** (some 600,000 characters). Long prompts start to cost real money per question, and models attend less reliably to the middle of very long inputs.
2. **Traffic grows** to where full-context cost passes about $25 a month: roughly 2,300 questions a month at today's size.
3. **Neo answers from private or per-person data,** such as one client's projects. Each person may see only their own passages, so the system has to select per request anyway. Trin in 1NEON works this way.
4. **The eval shows misses from length:** right facts present in the prompt, wrong answers.

## What it would look like

- Chunk each corpus document by section, with its page link and heading kept on every chunk.
- Embed chunks with a small embedding model (Titan Text Embeddings or Cohere Embed on Bedrock) when a corpus release changes them, keyed by digest so only changed chunks are re-embedded.
- Store vectors in a small index: S3 Vectors or a file shipped with the function at this size, not a database to run.
- On each question, fetch the top passages, always add the core pages (services, pricing, FAQ, contact) and the directives, and send that to the answering model.
- Keep the same eval; add a retrieval check that the expected passages come back for each question.

## What is built, and off

The fourth condition above showed in the December 30, 2026 answer test: rules and facts that were in the prompt, and answers that ignored them. So a search, a second layout, and a short rule list are in the code, all off until an answer test has run with them.

- **The search** (`app/src/retrieve.mjs`) is BM25, with no embeddings, index to store, or second model. It scores each page by its best section, counts title and heading words more, and searches a visitor's words together with the pages' words for the same subject ("wifi" with "networks", "quote" with "pricing").
- **`NEO_SOURCES`** picks what the prompt carries: `all` (today's, unchanged), `ranked` (every page, the best fit nearest the question, so nothing is missed), or `top:N` (seven standing pages and the N best fits). A question it can't rank, such as one in another language, gets every page.
- **`NEO_LAYOUT=sources-first`** puts the rules after the pages, so they are the last thing read before the question.
- **The measure** is `node app/eval/recall.mjs`: for 96 labeled questions (`app/eval/pages.json`), where the first page that holds the answer lands. Plain BM25 on page text puts it in the top 3 for 47% of them; the search as built, 85%, and in the top 5 for 94%. With `top:5` a right page is in the prompt for all 96, at about a fifth of the length. The unit tests fail if the top-8 share falls under 90%.
- **`NEO_RULES=lean`** swaps the long rule list (about 3,900 words, grown one test miss at a time) for a short one (about 1,000): each principle once, three examples of the voice, and the single cases left to the checks that already run on every reply.
- **The offline check** (`NEO_SOURCES=top:5 npm run eval:offline`, and with `--set holdout` or `--set skeptical`) confirms that every passage a question's expected answer rests on is still in the prompt.
- **To turn any of them on,** change its default in the code after a paid answer test with it, so the release check sees the change. Don't set the variables in the stack.

## Costs and risks of switching

- Cheaper per question (a few thousand tokens instead of tens of thousands), but more parts: an embedding job, an index, and a retrieval step to test and monitor.
- A retrieval miss fails quietly. Hybrid search (keywords plus vectors) and always including the core pages reduce that.
- A second, larger answering model can improve replies, but it raises the cost per question and is a separate choice from retrieval.

Neither design involves training a model: Neo reads the corpus at answer time, so a corpus release updates what it knows.

## Sources

- [Retrieval-augmented generation for knowledge-intensive NLP tasks](https://arxiv.org/abs/2005.11401), Lewis and others: the retrieval design.
- [Lost in the middle: how language models use long contexts](https://arxiv.org/abs/2307.03172), Liu and others: why very long prompts lose detail.
- [The probabilistic relevance framework: BM25 and beyond](https://www.staff.city.ac.uk/~sbrp622/papers/foundations_bm25_review.pdf), Robertson and Zaragoza: the ranking used here, and weighting titles above body text.
- [Long context prompting tips](https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/long-context-tips), Anthropic: documents first, instructions and the question last.
- [Prompt design at scale](https://arxiv.org/abs/2607.19257): across models, replies that follow every rule fall to none by 80 rules.
- [Amazon Bedrock Knowledge Bases](https://aws.amazon.com/bedrock/knowledge-bases/), AWS: managed chunking, embedding, and retrieval.
