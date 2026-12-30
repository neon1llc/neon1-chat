// app/src/sentences.mjs - Takes sentences out of a reply without leaving a loose end.

// Sentence breaks when removing prices; an abbreviation's period isn't one
const SENTENCE = /(?<=[.?!])(?<!\b(?:U\.S|approx|est|e\.g|i\.e)\.)\s+/;
const LIST_ITEM = /^\s*- /;
const LEAD_IN = /[:：]\s*$/;

// The line without its last sentence, the one that introduces what follows
const cutLeadIn = (line) =>
  line.trimEnd().split(/((?<=[.?!])(?<!\b(?:U\.S|approx|est|e\.g|i\.e)\.)\s+|(?<=[。？！]))/).slice(0, -2).join("").trimEnd();

// Removes the sentences `bad` picks, then any lead-in ("Typical ranges are:") whose list or
// paragraph went with them
export function dropSentences(text, bad) {
  const lines = text.split("\n").map((line) =>
    bad(line) ? { text: line.split(SENTENCE).filter((s) => !bad(s)).join(" "), cut: true } : { text: line, cut: false },
  );
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!LEAD_IN.test(lines[i].text)) continue;
    let j = i + 1;
    let lost = false;
    for (; j < lines.length && !lines[j].text.trim(); j++) lost ||= lines[j].cut;
    if (lost && !LIST_ITEM.test(lines[j]?.text ?? "")) lines[i] = { text: cutLeadIn(lines[i].text), cut: true };
  }
  return lines
    .filter((l) => !l.cut || l.text.trim())
    .map((l) => l.text)
    .filter((line, i, all) => line.trim() || (i > 0 && all[i - 1].trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A reply never ends on a lead-in or an empty bullet, whatever removed the rest
export function dropTrailingLeadIn(text) {
  const lines = text.split("\n").filter((line) => !/^\s*-\s*$/.test(line));
  while (lines.length) {
    const last = lines.at(-1);
    if (!last.trim()) lines.pop();
    else if (LEAD_IN.test(last)) lines[lines.length - 1] = cutLeadIn(last);
    else break;
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
