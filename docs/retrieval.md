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

## Costs and risks of switching

- Cheaper per question (a few thousand tokens instead of tens of thousands), but more parts: an embedding job, an index, and a retrieval step to test and monitor.
- A retrieval miss fails quietly. Hybrid search (keywords plus vectors) and always including the core pages reduce that.
- A second, larger answering model can improve replies, but it raises the cost per question and is a separate choice from retrieval.

Neither design involves training a model: Neo reads the corpus at answer time, so a corpus release updates what it knows.

## Sources

- [Retrieval-augmented generation for knowledge-intensive NLP tasks](https://arxiv.org/abs/2005.11401), Lewis and others: the retrieval design.
- [Lost in the middle: how language models use long contexts](https://arxiv.org/abs/2307.03172), Liu and others: why very long prompts lose detail.
- [Amazon Bedrock Knowledge Bases](https://aws.amazon.com/bedrock/knowledge-bases/), AWS: managed chunking, embedding, and retrieval.
