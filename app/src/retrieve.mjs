// app/src/retrieve.mjs - Pick the passages of neon1's pages that fit a question, so a question
// sends a few thousand characters of sources instead of the whole corpus.
//
// Plain lexical search, with no index service, no embeddings, and no network: the corpus is about
// fifty Markdown pages that change weekly, so the index is built in memory when a container starts.
//
// Prior art, reproduced here rather than added as a dependency:
// - Chunking by Markdown heading, with the page title and heading path kept on every chunk, as
//   LangChain's MarkdownHeaderTextSplitter does. Carrying the path is a cheap form of Anthropic's
//   "contextual retrieval": a chunk is found by the words of the section it sits in, not only its own.
// - Okapi BM25 scoring with Lucene's defaults (k1 = 1.2, b = 0.75) and its idf,
//   ln(1 + (N - n + 0.5) / (n + 0.5)), with heading words boosted as MiniSearch's field boosts do.
// - Lucene's EnglishMinimalStemmer for plurals, then truncation to six characters (McNamee and
//   Mayfield's n-gram and truncation stemming), so "certifications" finds "certified" and
//   "connection" finds "connect"; and CJKBigramFilter's overlapping bigrams for Chinese, Japanese,
//   and Korean text, which has no spaces between words.

const K1 = 1.2;
const B = 0.75;
// Words are cut to this many characters after the plural is taken off
const TRUNCATE = 6;
// Heading words count this many times, so "## Paying" finds a question about paying
const HEADING_BOOST = 2;
// A section longer than this is split at blank lines; a single longer paragraph or table stays whole
export const MAX_CHUNK = 1600;

// Function words that match everything and so rank nothing
const STOP = new Set(
  "a an and are as at be but by can could did do does doing for from had has have how i if in into is it its just me my of on or our ours so than that the their them then there these they this those to too us was we were what when where which who whom why will with would you your yours".split(
    " ",
  ),
);

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

// Lucene's EnglishMinimalStemmer: plurals only, so "prices" finds "price" and "policies" finds "policy"
export function stem(word) {
  if (word.length < 3 || !word.endsWith("s")) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("es") && /(?:ss|x|ch|sh|o)es$/.test(word)) return word.slice(0, -2);
  if (/(?:ss|us|is)$/.test(word)) return word;
  return word.slice(0, -1);
}

/** Lowercased, accent-free search terms: stemmed words, and bigrams for CJK runs */
export function terms(text) {
  const out = [];
  const flat = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const run of flat.match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (CJK.test(run)) {
      const chars = [...run];
      if (chars.length === 1) out.push(run);
      for (let i = 0; i < chars.length - 1; i++) out.push(chars[i] + chars[i + 1]);
    } else if (!STOP.has(run) && (run.length > 1 || /\d/.test(run))) {
      out.push(stem(run).slice(0, TRUNCATE));
    }
  }
  return out;
}

/**
 * One page as chunks: each heading's section, carrying the page title and the headings above it.
 * The text before the first subheading is the page's own chunk, under its title.
 */
export function chunkPage(name, text, max = MAX_CHUNK) {
  const lines = text.trim().split("\n");
  const title = /^# /.test(lines[0]) ? lines[0] : `# ${name}`;
  const sections = [];
  let path = [];
  let body = [];
  const flush = () => {
    const content = body.join("\n").trim();
    if (content) sections.push({ path: [...path], content });
    body = [];
  };
  for (const line of /^# /.test(lines[0]) ? lines.slice(1) : lines) {
    const h = /^(#{2,3}) /.exec(line);
    if (h) {
      flush();
      const level = h[1].length;
      path = [...path.slice(0, level - 2), line];
    } else body.push(line);
  }
  flush();
  if (!sections.length) sections.push({ path: [], content: "" });

  const chunks = [];
  for (const s of sections) {
    // A long section splits at blank lines into pieces up to the bound, in order
    const pieces = [];
    let piece = "";
    for (const para of s.content.split(/\n{2,}/)) {
      if (piece && piece.length + para.length + 2 > max) {
        pieces.push(piece);
        piece = para;
      } else piece = piece ? `${piece}\n\n${para}` : para;
    }
    if (piece || !pieces.length) pieces.push(piece);
    const heading = s.path.join("\n\n");
    const push = (content, head = null) =>
      chunks.push({
        id: `${name}#${chunks.length}`,
        page: name,
        title,
        heading,
        content,
        head,
        text: [heading, content].filter(Boolean).join("\n\n"),
        // What the chunk adds to the prompt: a table row after the first adds only its own line
        chars: head ? content.length - head.length : title.length + heading.length + content.length + 4,
      });
    for (const content of pieces) {
      // A long table becomes one chunk per row, each under the table's header row, so one row can be
      // found and sent alone (as LlamaIndex's table splitting does)
      const rows = content.split("\n");
      if (content.length > max / 2 && rows.length > 4 && rows.every((r) => r.startsWith("|")) && /^\|[\s:|-]+\|$/.test(rows[1])) {
        const head = `${rows[0]}\n${rows[1]}`;
        for (const row of rows.slice(2)) push(`${head}\n${row}`, head);
      } else push(content);
    }
  }
  return chunks;
}

/** A BM25 index over every page's chunks, built once per corpus */
export function buildIndex(pages) {
  const chunks = pages.flatMap((p, order) => chunkPage(p.name, p.text).map((c) => ({ ...c, order })));
  const df = new Map();
  let total = 0;
  for (const c of chunks) {
    const head = terms(`${c.title} ${c.heading}`);
    const bag = [...terms(c.content), ...Array.from({ length: HEADING_BOOST }, () => head).flat()];
    c.tf = new Map();
    for (const t of bag) c.tf.set(t, (c.tf.get(t) ?? 0) + 1);
    c.len = bag.length;
    total += bag.length;
    for (const t of c.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const n = chunks.length;
  const idf = new Map([...df].map(([t, d]) => [t, Math.log(1 + (n - d + 0.5) / (d + 0.5))]));
  return { chunks, idf, avg: total / Math.max(n, 1) };
}

/**
 * Each chunk's BM25 score for weighted query terms ({ term: weight }); the weights let the latest
 * question count more than earlier turns of the conversation
 */
export function score(index, query) {
  return index.chunks.map((c) => {
    let s = 0;
    for (const [t, w] of Object.entries(query)) {
      const f = c.tf.get(t);
      if (!f) continue;
      s += w * index.idf.get(t) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * c.len) / index.avg)));
    }
    return s;
  });
}

/**
 * Query terms from the visitor's turns: the latest at full weight, the two before at half, plus
 * topic words at half weight (query expansion, as Lucene's synonym filters do at query time)
 */
export function queryFrom(turns, expansion = "") {
  const q = {};
  // Words a raised topic adds (a question about paying up front should find "deposit"), at half weight
  for (const t of new Set(terms(expansion))) q[t] = 0.5;
  turns.slice(-3).forEach((text, i, all) => {
    const w = i === all.length - 1 ? 1 : 0.5;
    for (const t of new Set(terms(text))) q[t] = Math.max(q[t] ?? 0, w);
  });
  return q;
}

/**
 * The chunks for one question, within a character budget, in four passes: `pinned` sections that
 * every answer leans on, the `lead` best matches, then `pages` (what a rule for this question names: a section when it gives a
 * heading (its `best` few chunks by score, if given), the page's opening with `intro`, otherwise the
 * page's best-matching chunk), then the
 * best-scoring chunks. Returned
 * in corpus order, so a page reads top to bottom.
 */
export function select(index, query, { budget, pinned = [], pages = [], lead = 1, floor = 0.3 } = {}) {
  const scores = score(index, query);
  const ranked = scores.map((s, i) => [s, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
  const top = ranked[0]?.[0] ?? 0;
  const picked = new Set();
  let used = 0;
  const take = (i) => {
    if (picked.has(i)) return;
    picked.add(i);
    used += index.chunks[i].chars;
  };
  // A section by page title and heading text (only its table rows with `rows`), or a page's opening
  // with `intro`
  const section = ({ page, heading = "", intro = false, rows = false }) =>
    index.chunks
      .map((c, i) => (c.page === page && (intro ? !c.heading : c.heading.includes(heading)) && (!rows || c.head) ? i : -1))
      .filter((i) => i >= 0);
  // Pinned sections, named by page title and heading text, whatever the budget
  for (const p of pinned) section(p).forEach(take);
  // The `lead` best matches next, so a strong match is never crowded out by a topic's pages
  for (const [, i] of ranked.slice(0, lead)) if (used + index.chunks[i].chars <= budget) take(i);
  for (const p of pages) {
    // A named section's `best` few chunks by score, as many as fit
    if (p.best) {
      const ids = section(p).filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a]).slice(0, p.best);
      for (const i of ids) if (used + index.chunks[i].chars <= budget) take(i);
      continue;
    }
    // A named section whole, or a page's opening, if it fits
    if (p.heading || p.intro) {
      const ids = section(p).filter((i) => !picked.has(i));
      if (used + ids.reduce((n, i) => n + index.chunks[i].chars, 0) <= budget) ids.forEach(take);
      continue;
    }
    // Otherwise the page's best chunk, or its first when nothing in it matches
    const ids = index.chunks.map((c, i) => (c.page === p.page ? i : -1)).filter((i) => i >= 0);
    if (!ids.length) continue;
    const best = ids.reduce((a, b) => (scores[b] > scores[a] ? b : a), ids[0]);
    if (used + index.chunks[best].chars <= budget) take(best);
  }
  // Then by score while the budget allows, never below a share of the best score
  for (const [s, i] of ranked) {
    if (s < top * floor) break;
    if (!picked.has(i) && used + index.chunks[i].chars <= budget) take(i);
  }
  return [...picked].sort((a, b) => a - b).map((i) => index.chunks[i]);
}

/** Chunks as SOURCES text: each page's title once, then its chosen sections in order */
export function render(chunks) {
  const pages = [];
  for (const c of chunks) {
    const last = pages.at(-1);
    if (last?.page === c.page) last.parts.push(c);
    else pages.push({ page: c.page, title: c.title, parts: [c] });
  }
  return pages
    .map(({ title, parts }) => {
      let seen = "";
      let head = null;
      const body = [];
      for (const c of parts) {
        // Rows of one table read as one table again
        if (c.head && c.head === head && c.heading === seen) {
          body[body.length - 1] += `\n${c.content.slice(c.head.length + 1)}`;
          continue;
        }
        // A heading shown once per page, even when two pieces of one long section are chosen
        body.push(c.heading && c.heading === seen ? c.content : c.text);
        seen = c.heading;
        head = c.head;
      }
      return [title, ...body].join("\n\n");
    })
    .join("\n\n---\n\n");
}
