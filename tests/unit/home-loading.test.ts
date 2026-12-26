/* PM 2026-12-24: landing on Home after onboarding shows the route loading
   screen while the curation rails build. Pinned: the main line, the sub
   line, and the app-wide body font on both.
   Run: node --test tests/unit/home-loading.test.ts */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FE = join(import.meta.dirname, "..", "..", "src", "frontend");
const LOADING = readFileSync(join(FE, "app", "(app)", "home", "loading.tsx"), "utf8");

describe("home route loading screen (post-onboarding)", () => {
  test("main text: 'Give us a moment. Ally is finding picks for you.'", () => {
    assert.ok(LOADING.includes("Give us a moment. Ally is finding picks for you."));
  });
  test("sub text: 'We're putting together your personalised curation from what you told us.'", () => {
    assert.ok(LOADING.includes("We’re putting together your personalised curation from what you told us."));
  });
  test("both lines use the app body font (var(--font-body))", () => {
    const uses = LOADING.match(/fontFamily:\s*"var\(--font-body\)"/g) ?? [];
    assert.ok(uses.length >= 2, `expected fontFamily on container and both lines, got ${uses.length}`);
  });
  test("announces itself as a status for assistive tech", () => {
    assert.match(LOADING, /role="status"/);
  });
});
