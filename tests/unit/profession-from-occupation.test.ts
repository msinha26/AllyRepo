/* PM 2026-12-30, found by reading a real profile row: profiles.profession
   was null while onboarding_answers held occupation = "Student".

   There is no "profession" question. The onboarding key is OCCUPATION -
   clarify.ts carries the alias { profession: "occupation" } - so
   `if (answers.profession)` never fired for anyone, the column stayed
   null, and the ASKER PROFILE sent to the chatbot had no Profession line
   at all. Every personalised answer has been composed without it.

   Run: node --test --experimental-strip-types tests/unit/profession-from-occupation.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const CLARIFY = readFileSync(new URL("../../src/frontend/lib/clarify.ts", import.meta.url), "utf8");

describe("the profession comes from the question that actually exists", () => {
  test("occupation is read, with profession still accepted", () => {
    assert.match(STORE, /const occupation = answers\.profession \?\? answers\.occupation;/);
    assert.match(STORE, /if \(occupation\) p\.profession = occupation;/);
  });

  test("and the alias that proves the key is occupation is still there", () => {
    assert.match(CLARIFY, /SKIP_ALIASES[^=]*=\s*\{ profession: "occupation" \}/);
  });

  test("the chatbot still sends it when it is set", () => {
    assert.match(STORE, /p\.profession \? `Profession: \$\{p\.profession\}` : null/);
  });
});
