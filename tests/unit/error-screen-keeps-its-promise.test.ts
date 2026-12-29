/* PM 2026-12-29: "When user typed in the AI chatbot - something went wrong
   was displayed" - and the card then sat there.

   The error was the stale-action one: that copy renders ONLY when the
   message matches /was not found on the server|Failed to find Server
   Action/, which means the open tab's client bundle is older than the
   deployed server. Four deploys went out while the tab stayed open.

   But the screen said "this page is reloading itself so everything
   matches", and it was not: the reload lived only inside the button's
   onClick. The screen promised an automatic recovery and then waited for a
   tap that the person had just been told was unnecessary.

   Run: node --test --experimental-strip-types tests/unit/error-screen-keeps-its-promise.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const ERR = readFileSync(
  new URL("../../src/frontend/app/error.tsx", import.meta.url), "utf8");

describe("the stale-action screen does what it says", () => {
  test("it reloads itself, not only when tapped", () => {
    assert.match(ERR, /useEffect\(\(\) => \{\s*\n\s*if \(!staleAction\) return;/,
      "an effect, so it runs on render rather than waiting for a click");
    assert.match(ERR, /\}, \[staleAction\]\);/);
  });

  test("the copy and the behaviour agree", () => {
    assert.match(ERR, /this page is reloading itself so everything matches/);
  });

  test("once only - a build that still errors must not loop", () => {
    /* Both paths share one key, so the automatic reload and the button
       cannot each spend a turn. */
    assert.equal((ERR.match(/ally-reloaded-for-action/g) ?? []).length, 4,
      "a read and a write in each path - the effect and the button - on ONE key");
  });

  test("the button stays, as the manual way out", () => {
    assert.match(ERR, /\{staleAction \? "Reload Ally" : "Try again"\}/);
  });

  test("every storage touch is guarded - this screen cannot be allowed to throw", () => {
    const effect = ERR.slice(ERR.indexOf("if (!staleAction) return;"),
                             ERR.indexOf("}, [staleAction]);"));
    assert.equal((effect.match(/try \{/g) ?? []).length, 3,
      "the read, the write and the reload itself");
    assert.doesNotMatch(effect, /sessionStorage\.(get|set)Item\([^)]*\);(?![^]*catch)/);
  });

  test("the message is still only for the stale-action case", () => {
    assert.match(ERR, /const staleAction = \/was not found on the server\|Failed to find Server Action\/i\.test/,
      "a generic crash must not claim Ally was just updated");
  });
});
