# Permission-aware organizational knowledge assistant (https://neon1.tech/)

Staff spent minutes searching Microsoft 365, or asked a senior colleague.

*accounting firm · cloud & AI*

neon1 subcontracted engagement, 2026

**Permission-aware retrieval** · subcontracted implementation

| | In short |
|---|---|
| **The problem** | Staff spent minutes searching Microsoft 365, or asked a senior colleague. |
| **The work** | An AWS Bedrock assistant that answers from approved documents each person may see. |
| **The results** | Evaluation described; figures are author-reported, not independently verified. |
| **After handover** | Next, an MCP server so agents search with the same permissions. |

## The problem

The firm's knowledge was spread across Microsoft 365: policies, manuals, Word files, PDFs, and client documents. A routine lookup took 2 to 10 minutes, often by asking a senior colleague. Drafts, old versions, and restricted files sat next to the right answer, so a simple chatbot would have been risky.

The ask: staff ask normal questions and get the approved answer with its document, and the AI is never more authoritative than the source.

## The work

The contracting consultancy brought me in as a subcontractor. We designed it together, and the consultancy maintains it. I handled ingestion, embeddings, retrieval, and answer quality.

- Only approved Microsoft 365 libraries sync into versioned, encrypted S3, with source, version, and access details.
- Bedrock Knowledge Bases, Titan embeddings, and OpenSearch Serverless run hybrid search, so exact form numbers match as well as reworded questions.
- Each question is checked against what that person may see before retrieval. The assistant answers from the passages, with citations, or says it doesn't know.
- Terraform and GitHub Actions deploy it, and CloudWatch tracks ingestion, retrieval, and answer time.

## The results

These figures are author-reported from project write-ups. They have not been independently verified, and the original measurement records are not available for review. They describe the reported evaluation, not a guarantee or a prediction for another project.

| Measure                                  | Before       | After  |
|------------------------------------------|--------------|--------|
| Median lookup, answer and source checked | ~4.8 min     | 13.6 s |
| Slowest 5% of lookups                    | up to 10 min | ~24 s  |
| Right passage found (recall at 8)        | 72%          | 94%    |
| Answers fully supported by their source  | 78%          | 92%    |
| Interruptions of senior staff per week   | ~18          | ~7     |

Measured on 80 representative questions, including ones it should refuse, judged by two reviewers. A fast answer from the wrong document counted as a failure. Times after launch come from the start and end the system records for each lookup, as metrics only, with no question or answer text. Where the old way left no record, such as lookups before launch or interruptions of senior staff, the figure is the staff's own estimate from a short survey.

These results describe that test set, not a guarantee, so each answer carries citations to check.


## After handover

Microsoft 365 stays the source of truth, and the index can be rebuilt from it anytime. The firm decides which documents are approved and who sees them. Next is an MCP server over the same retrieval, so agents use the firm's knowledge with the same permissions, then narrow, reviewable agent actions where they save real time.
