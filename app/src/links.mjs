// app/src/links.mjs - Every link a visitor sees is one the sources contain.

import { BOOKING } from "./prompt.mjs";

// Every link the sources contain, normalized without a trailing slash
const URLS = /(?:https?:\/\/|mailto:)[^\s<>"'()\]]+[^\s<>"'().,;:!?\]]/g;
const bare = (url) => url.replace(/\/$/, "");

export function allowedLinks(corpus) {
  return new Set([...corpus.matchAll(URLS)].map((m) => bare(m[0])).filter((url) => !url.includes("localhost")));
}

// Models sometimes invent plausible URLs. Markdown links keep their label and point only to
// URLs the sources contain (otherwise the label stays as plain text), and a bare URL becomes
// a labeled link, so every link a visitor sees is real and reads cleanly
export function cleanLinks(text, allowed) {
  const known = (url) => allowed.has(bare(url)) || allowed.has(bare(`https://${url}`));
  // The pages link each other as files ("../engagement/pricing.md"), and the model copies that. Such a link goes
  // to the one page in the sources whose address ends with that folder and name; with none or several, it stays text
  const pageFor = (url) => {
    const path = /^(?:\.\.?\/)*((?:[a-z0-9-]+\/)?[a-z0-9-]+)\.md(#[\w-]+)?$/i.exec(url);
    if (!path) return null;
    const found = [...allowed].filter((known) => known.endsWith(`/${path[1].toLowerCase()}`));
    return found.length === 1 ? `${found[0]}/` : null;
  };
  const full = (url) => (/^(https?:|mailto:)/.test(url) ? url : `https://${url}`);
  const label = (url) => bare(url.replace(/^(https?:\/\/|mailto:)/, "").replace(/^www\./, ""));

  // Placeholders keep finished links out of the bare-URL pass below
  const links = [];
  const keep = (md) => `\u0000${links.push(md) - 1}\u0000`;

  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => (known(url) ? keep(`[${text}](${full(url)})`) : pageFor(url) ? keep(`[${text}](${pageFor(url)})`) : text))
    .replace(/(?:https?:\/\/|mailto:)[^\s<>"'()\]]+[^\s<>"'().,;:!?\]]|\b[\w-]+\.(?:com|tech|io)\/[^\s<>"'()\]]*[^\s<>"'().,;:!?\]]/g, (url) =>
      // An invented booking or neon1 address goes to the real one. Another site's, such as the visitor's own, is
      // never passed off as neon1's
      known(url) ? keep(`[${label(url)}](${full(url)})`) : /\bcalendly\.com\b/i.test(url) ? keep(`[neon1's booking page](${BOOKING})`) : /neon1/i.test(url) ? keep("[neon1.tech](https://neon1.tech)") : "that address",
    )
    .replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
}
