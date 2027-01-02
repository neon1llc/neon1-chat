// app/test/links.test.mjs - Keeps reply links within the source pages.

import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedLinks, cleanLinks } from "../src/links.mjs";

test("source links are normalized and localhost links are excluded", () => {
  assert.deepEqual(
    [...allowedLinks("Read https://neon1.tech/knowledge/ and mailto:hello@neon1.tech. http://localhost:3000/dev")],
    ["https://neon1.tech/knowledge", "mailto:hello@neon1.tech"],
  );
});

test("known links are kept and unknown markdown links become plain labels", () => {
  const allowed = allowedLinks("https://neon1.tech/services/");
  assert.equal(
    cleanLinks("[Services](https://neon1.tech/services/) and [Made up](https://neon1.tech/guess)", allowed),
    "[Services](https://neon1.tech/services/) and Made up",
  );
});

test("a bare known address becomes a labeled link and an invented address is removed", () => {
  const allowed = allowedLinks("https://neon1.tech/services/");
  assert.equal(
    cleanLinks("See https://neon1.tech/services/. Also visit https://neon1.tech/guess.", allowed),
    "See [neon1.tech/services](https://neon1.tech/services/). Also visit [neon1.tech](https://neon1.tech).",
  );
});

test("a relative source page resolves only when its destination is unique", () => {
  const allowed = allowedLinks("https://neon1.tech/knowledge/services/ https://neon1.tech/knowledge/pricing/");
  assert.equal(cleanLinks("[Services](../services.md)", allowed), "[Services](https://neon1.tech/knowledge/services/)");
  assert.equal(cleanLinks("[Missing](../missing.md)", allowed), "Missing");
});
