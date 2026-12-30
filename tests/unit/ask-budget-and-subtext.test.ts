/* PM 2026-12-29, the housing ask screen:
   "Update budget to 25000 by default. Add Rupee symbol which cant be
   deleted by user. Remove the message below the textbox - Your usual is 8."
   and
   "Remove the attached message... It tells that user maps data, etc. This
   is not happening now. What is happening is that when the user asks the
   question, it is posted to the locals of that area. And when the locals
   respond, the response will be visible in the queries."

   Run: node --test --experimental-strip-types tests/unit/ask-budget-and-subtext.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const ASK = readFileSync(
  new URL("../../src/frontend/app/(app)/ask/page.tsx", import.meta.url), "utf8");
const CSS = readFileSync(
  new URL("../../src/frontend/app/globals.css", import.meta.url), "utf8");

describe("the budget box", () => {
  test("starts at 25,000", () => {
    assert.match(ASK, /const BUDGET_DEFAULT_RUPEES = 25000;/);
    assert.match(ASK, /defaultValue=\{BUDGET_DEFAULT_RUPEES\}/);
  });

  test("the stored per-profile figure no longer fills it", () => {
    assert.doesNotMatch(ASK, /defaultValue=\{p\.budgetDefaultMinor/,
      "it was showing 8, which is not a housing budget");
  });

  test("the 'your usual is' line is gone", () => {
    assert.doesNotMatch(ASK, /Your usual is/);
    assert.doesNotMatch(ASK, /applies to this request only/);
  });

  test("the rupee sign cannot be deleted, because it is not in the value", () => {
    assert.match(ASK, /<span aria-hidden="true" className="rupee-affix">₹<\/span>/);
    assert.match(CSS, /\.rupee-affix \{/);
    assert.match(CSS, /pointer-events: none;/,
      "nothing to select, nothing to delete");
    assert.match(ASK, /style=\{\{ paddingLeft: 26 \}\}/,
      "the digits start clear of the sign");
    assert.match(ASK, /<label className="field" style=\{\{ position: "relative" \}\}>/,
      "the affix is positioned against the field");
  });

  test("and the box is still a validated number input", () => {
    /* PM 2026-12-08: alphabets, special characters, decimals and negatives
       are refused by the input itself. A sign inside the VALUE would have
       broken every one of those. */
    assert.match(ASK, /type="number"/);
    assert.match(ASK, /inputMode="numeric"/);
    assert.match(ASK, /min=\{0\}/);
  });
});

describe("the subtext says what actually happens", () => {
  test("the maps-data claim is gone", () => {
    assert.doesNotMatch(ASK, /Ally answers from maps data/);
    assert.doesNotMatch(ASK, /names its source every time/);
  });

  test("it says who is notified, and where the replies appear", () => {
    /* PM 2026-12-30: this named mapArea - and mapArea falls back to
       areasSnapshot()[0], the city's FIRST area alphabetically, whenever
       the URL carries none. So it told someone who had picked five areas
       that "locals of Adarsh Nagar are notified". The audience is now
       read from the live selection instead of guessed. */
    assert.match(ASK, /<AskAudience initial=\{askedAreas\} before="Once you ask, " after=" are notified\." \/>/);
    assert.match(ASK, /you&apos;ll find their answers in the Queries tab\./);
  });

  test("and it never names an area that was not chosen", () => {
    const body = ASK.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    assert.equal((body.match(/mapArea\?\.name \?\? "this area"/g) ?? []).length, 1,
      "only the fallback inside askedNames may reach for the map's area");
  });
});
