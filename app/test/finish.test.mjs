// app/test/finish.test.mjs - The last touches on a reply: dashes, the closing line, neon1's voice, and copied links.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ensureHuman } from "../src/human-route.mjs";
import { neon1Voice } from "../src/voice.mjs";

test("a question that asks what something is gets no closing line", () => {
  const soc = "SOC 2 is an independent auditor's report. neon1's SOC 2 readiness work prepares a company for it.";
  assert.equal(ensureHuman(soc, "What is SOC 2?"), soc);
  const runs = "Four phases. In Needs, neon1 provides a recommendation or options.";
  assert.equal(ensureHuman(runs, "How does a neon1 project run, step by step?"), runs);
  // Asking for help, a cost, or a certification neon1 holds still gets it
  assert.match(ensureHuman("neon1 can roll it out.", "What is MFA, and can you set it up for us?"), /neon1 can help directly/);
  assert.match(ensureHuman("The pages list one certification: AWS Certified Cloud Practitioner (2025).", "Do you have AWS certifications?"), /neon1 can help directly/);
  assert.match(ensureHuman("Change the password from a clean device.", "What is phishing? Someone here clicked a link."), /neon1 can help directly/);
  // An urgent or health-data turn keeps the full closing line, with the email, even when the call is named
  assert.match(ensureHuman("A signed agreement comes before the first call.", "We store patient records. Can you start now?"), /first call\.\n\nneon1 can help directly: .*hello@neon1\.tech/s);
});

test("we and a verb after 'then' follow neon1", () => {
  assert.equal(neon1Voice("We design, build, or fix just enough to make it work, then hand it over to you."), "neon1 designs, builds, or fixes just enough to make it work, then hands it over to you.");
  assert.equal(neon1Voice("We helped a small business join its point-of-sale and order tracking into one view."), "neon1 helped a small business join its point-of-sale and order tracking into one view.");
  assert.equal(neon1Voice("You test it, then hand it to your staff."), "You test it, then hand it to your staff.");
});

test("a lone dash before a clause ends the sentence, and a pair stays an aside", async () => {
  const { splitAtDash } = await import("../src/chat.mjs");
  assert.equal(splitAtDash("An AWS migration has no fixed cost \u2014 it depends on the data. Next."), "An AWS migration has no fixed cost. It depends on the data. Next.");
  assert.equal(splitAtDash("You can [book the call](https://calendly.com/book-neon1/initial) \u2014 it shows what's open."), "You can [book the call](https://calendly.com/book-neon1/initial). It shows what's open.");
  const aside = "A quick fix \u2014 a few hours on one thing \u2014 gets one quote.";
  assert.equal(splitAtDash(aside), aside);
  // The name keeps its small n at the start of the sentence the dash made
  assert.equal(splitAtDash("Yes \u2014 neon1 handles printers."), "Yes. neon1 handles printers.");
  const list = "Three parts \u2014 planning, testing, and cutover.";
  assert.equal(splitAtDash(list), list);
});

test("a link the model copied as a file goes to that page, and one that fits no page stays text", async () => {
  const { allowedLinks, cleanLinks } = await import("../src/links.mjs");
  const allowed = allowedLinks("(https://neon1.tech/knowledge/engagement/pricing/) (https://neon1.tech/knowledge/engagement/contact/) (https://neon1.tech/knowledge/guides/contact/)");
  assert.equal(cleanLinks("See [the pricing page](../engagement/pricing.md).", allowed), "See [the pricing page](https://neon1.tech/knowledge/engagement/pricing/).");
  assert.equal(cleanLinks("See [pricing](pricing.md#quick-fixes).", allowed), "See [pricing](https://neon1.tech/knowledge/engagement/pricing/).");
  assert.equal(cleanLinks("Ask for [the template](../templates/baa-request.md).", allowed), "Ask for the template.");
  // Two pages end in /contact, so the bare name isn't guessed
  assert.equal(cleanLinks("See [contact](contact.md).", allowed), "See contact.");
  assert.equal(cleanLinks("See [contact](../engagement/contact.md).", allowed), "See [contact](https://neon1.tech/knowledge/engagement/contact/).");
});

test("links between corpus documents become page addresses when Neo's pages are built", async () => {
  const { wholeLinks } = await import("../../scripts/build-corpus.mjs");
  const { pageAddresses } = await import("../../scripts/build-corpus.mjs");
  const pages = pageAddresses({
    files: [{ source: "corpus/products/aws-clip.md", id: "product-aws-clip", section: "products", published: "https://github.com/neon1llc/aws-clip" }, { source: "corpus/products/unlisted.md", id: "product-unlisted", section: "products" }],
    pages: {
      "corpus/engagement/pricing.md": { id: "company-pricing", section: "engagement" },
      "corpus/engagement/contact.md": { id: "company-contact", section: "engagement" },
      "corpus/templates/baa-request.md": { id: "templates-baa-request", section: "templates" },
      "corpus/blog/why-neon1.md": { id: "blog-why-neon1", section: "blog" },
    },
  });
  // A document published elsewhere links there, and one Neo carries links to the page its title names
  assert.equal(wholeLinks("[CLIP](../products/aws-clip.md) and [other](../products/unlisted.md).", "corpus/guides/x.md", pages), "[CLIP](https://github.com/neon1llc/aws-clip) and [other](https://neon1.tech/knowledge/products/unlisted/).");
  // An older bundle with no list of pages falls back to the documents it carries
  assert.equal(pageAddresses({ files: [{ source: "corpus/faq/help.md", id: "faq-help", section: "faq" }] })["corpus/faq/help.md"], "https://neon1.tech/knowledge/faq/help/");
  const from = "corpus/guides/do-you-need-a-baa.md";
  assert.equal(wholeLinks("See [pricing](../engagement/pricing.md#quick-fixes).", from, pages), "See [pricing](https://neon1.tech/knowledge/engagement/pricing/#quick-fixes).");
  assert.equal(wholeLinks("The [BAA request](../templates/baa-request.md) comes first.", from, pages), "The [BAA request](https://neon1.tech/knowledge/templates/baa-request/) comes first.");
  assert.equal(wholeLinks("[Contact](contact.md) or [why](../blog/why-neon1.md).", "corpus/engagement/pricing.md", pages), "[Contact](https://neon1.tech/knowledge/engagement/contact/) or [why](https://neon1.tech/blog/why-neon1/).");
  // A document with no page keeps its words, and links that are already whole are left alone
  assert.equal(wholeLinks("See [the notes](../internal/notes.md) and [the site](https://neon1.tech/).", from, pages), "See the notes and [the site](https://neon1.tech/).");
  assert.equal(wholeLinks("Jump to [below](#when-the-price-can-change).", from, pages), "Jump to [below](#when-the-price-can-change).");
});
