/* PM 2026-12-28: "When user adds a new rhythm or deletes an existing
   rhythm, it takes a few seconds. During these few seconds, user doesn't
   know whether anything is going on in the background."

   The rhythm screen had NO feedback of any kind - no optimistic state, no
   pending indicator, nothing. Every other screen in Ally had gained one;
   this one was missed.

   WHERE THE SECONDS GO. addSlotAction and removeSlotAction each call
   requireUser() - which hydrates 29 tables - then write in memory, then
   await the mirror drain, then revalidate, and the revalidated render
   pays the hydration AGAIN. /rhythm measures p50 1.53s in production for
   a plain GET, so an action is roughly twice that plus the drain.

   This commit does not make that faster. It makes it VISIBLE, and makes
   the one part that can be instant instant: the deleted card goes at once
   rather than after the round trip.

   Run: node --test --experimental-strip-types tests/unit/rhythm-feedback.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const read = (f: string) => readFileSync(
  new URL(`../../src/frontend/app/(app)/rhythm/${f}`, import.meta.url), "utf8");
const CARD = read("SlotCard.tsx");
const ADD = read("AddSlot.tsx");

describe("adding a rhythm says it is working", () => {
  test("the add form carries the same loader every other wait uses", () => {
    assert.match(ADD, /<SavingNote heading="Please wait, your rhythm is being added\." sub=\{null\} \/>/);
  });

  test("and it sits INSIDE the form, which is what makes it fire", () => {
    const form = ADD.slice(ADD.indexOf("<form action={addSlotAction}"));
    const body = form.slice(0, form.indexOf("</form>"));
    assert.match(body, /<SavingNote/, "useFormStatus only sees a pending action from inside");
  });
});

describe("deleting a rhythm is instant, not eventual", () => {
  test("the card is removed optimistically", () => {
    assert.match(CARD, /const \[removed, applyRemoved\] = useOptimistic\(false, \(_s, _v: true\) => true\);/);
    assert.match(CARD, /if \(removed\) return null;/);
  });

  test("the delete posts inside a transition, so the optimistic state holds", () => {
    /* The transition is async now, so the failure can be caught - but the
       apply still comes FIRST and the post still happens inside it, which
       is what keeps the optimistic state from being thrown away. */
    assert.match(CARD, /applyRemoved\(true\);\s*\n\s*startTransition\(async \(\) => \{/);
    assert.match(CARD, /await removeSlotAction\(fd\);/);
  });

  test("NO loader on the card - it would unmount before it drew", () => {
    /* PM 2026-12-29, after asking what delete actually does: applyRemoved
       unmounts the whole card in the same commit, so a SavingNote inside
       it could never appear. One was there and was dead code. The card
       going IS the feedback. */
    assert.ok(!/SavingNote/.test(CARD),
      "a loader inside a card that unmounts itself can never render");
    assert.match(CARD, /if \(removed\) return null;/);
  });

  test("but a FAILED delete is not silent", () => {
    /* The optimistic removal unwinds and the card reappears. Without this
       it reappears with no explanation - which looks exactly like the bug
       it was meant to prevent. */
    assert.match(CARD, /setProblem\("Ally couldn't remove that just now\. Nothing was lost - try again\."\)/);
    assert.match(CARD, /role="alert"/);
    assert.match(CARD, /try \{\s*\n\s*await removeSlotAction\(fd\);\s*\n\s*\} catch \{/);
  });

  test("the delete inside the EDIT panel says so too", () => {
    const form = ADD.slice(ADD.indexOf("<form action={removeSlotAction}"));
    assert.match(form.slice(0, form.indexOf("</form>")), /<SavingNote/);
  });
});

describe("nothing is claimed that did not happen", () => {
  test("a failed delete unwinds - useOptimistic, not useState", () => {
    /* useState would leave the card gone after a failed action. React
       unwinds an optimistic value when the transition rejects. */
    assert.ok(!/const \[removed, setRemoved\] = useState/.test(CARD),
      "the removal must be optimistic, so a failure brings the card back");
  });

  test("hooks stay above the first return", () => {
    const fn = CARD.slice(CARD.indexOf("export function SlotCard"));
    const head = fn.slice(0, fn.indexOf("if (removed) return null;"));
    for (const h of ["useTransition()", "useOptimistic(", "useState(false)"]) {
      assert.ok(head.includes(h), `${h} must run before the early return`);
    }
  });
});
