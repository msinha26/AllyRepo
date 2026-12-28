/* PM 2026-12-28: "Loading still." The area card sat on "Preparing a
   recommendation for Padgol" and never cleared.

   It was not a slow fetch. The request log:

     POST /home   status 404   duration 0.36s

   A 404 on a server action is a STALE ACTION ID - the page had been open
   since an earlier build and posted an id the deployed one does not have.
   The action never ran, so useFormStatus never stopped being pending, and
   the overlay had no other way out: it is driven by that flag and nothing
   else.

   A deploy is the common cause, but anything that stops the action
   returning looks identical from the screen. So the wait is bounded.

   Run: node --test --experimental-strip-types tests/unit/loader-cannot-hang.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(
  new URL("../../src/frontend/components/AreaSelect.tsx", import.meta.url), "utf8");

describe("the wait has an end", () => {
  test("a timer starts when the action goes pending", () => {
    assert.match(SRC, /const \[tooLong, setTooLong\] = useState\(false\);/);
    assert.match(SRC, /const t = setTimeout\(\(\) => setTooLong\(true\), [0-9_]+\);/);
  });

  test("and it is cleared when the action returns, so a fast one never trips it", () => {
    assert.match(SRC, /if \(!pending\) \{ setTooLong\(false\); return; \}/);
    assert.match(SRC, /return \(\) => clearTimeout\(t\);/);
  });

  test("the bound clears a real build, which is two rails of 9s each", () => {
    const ms = Number(/setTooLong\(true\), ([0-9_]+)\)/.exec(SRC)![1]!.replace(/_/g, ""));
    assert.ok(ms >= 20_000, `must not fire while a genuine build runs, got ${ms}ms`);
    assert.ok(ms <= 30_000, `but must fire before the person gives up, got ${ms}ms`);
  });
});

describe("what it says when it gives up", () => {
  test("it stops claiming to be working", () => {
    assert.match(SRC, /This is taking longer than it should\./);
    assert.ok(SRC.indexOf("if (tooLong)") < SRC.indexOf("Preparing a recommendation"),
      "the give-up card replaces the working card, it does not sit beside it");
  });

  test("it reassures, because nothing WAS lost", () => {
    assert.match(SRC, /Nothing you did was lost\./);
  });

  test("and offers the one thing that fixes a stale action id", () => {
    assert.match(SRC, /window\.location\.reload\(\)/);
    assert.match(SRC, /Reload the page/);
    assert.match(SRC, /minHeight: 44/, "a real tap target, like every other control");
  });

  test("the reload is guarded - this screen must not be able to throw", () => {
    assert.match(SRC, /try \{ window\.location\.reload\(\); \} catch/);
  });
});

describe("hook order is not disturbed", () => {
  test("both hooks run BEFORE the early return", () => {
    const start = SRC.indexOf("function FetchingNote");
    /* To the NEXT top-level declaration, not the first "\n}" - the body is
       full of closing braces (JSX, objects) and slicing at one of those
       cut the test off before the hooks it is checking. */
    const next = SRC.indexOf("\nexport function", start);
    const body = SRC.slice(start, next === -1 ? undefined : next);
    assert.ok(body.indexOf("useState(false)") < body.indexOf("if (!pending) return null;"),
      "useState above the return");
    assert.ok(body.indexOf("useEffect(") < body.indexOf("if (!pending) return null;"),
      "useEffect above the return");
  });
});
