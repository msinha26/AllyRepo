/* PM 2026-12-29, three reports on Find Company.

   1. "the query that he had earlier typed vanished... pre-populate the
      question that he had typed earlier." Every REFUSAL path already
      carried the text back in ?q=. The person's own deliberate "No - let
      me rephrase" was the only way back that dropped it, and rephrasing
      means editing what you wrote.

   2. "for some time, user did not know what is happening because the
      button was just pressed or not pressed." confirmChatAction vets the
      question with a model before it can redirect, so the wait is real -
      what was missing was saying so.

   3. "keep the background color of the container in which the error is
      shown... consistent." /ask used .notice-warn and .notice-danger with
      real backgrounds; Find Company used white cards with a coloured
      border, so the same sentence looked like a warning on one screen and
      an ordinary panel on the other.

   Run: node --test --experimental-strip-types tests/unit/find-company-wait-and-notices.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const ACTIONS = readFileSync(new URL("../../src/frontend/lib/actions.ts", import.meta.url), "utf8");
const PAGE = readFileSync(
  new URL("../../src/frontend/app/(app)/chats/new/page.tsx", import.meta.url), "utf8");
const FORM = readFileSync(
  new URL("../../src/frontend/app/(app)/chats/new/CreateChatForm.tsx", import.meta.url), "utf8");
const ASK = readFileSync(
  new URL("../../src/frontend/app/(app)/ask/page.tsx", import.meta.url), "utf8");

describe("rephrasing keeps what you wrote", () => {
  test("the question rides back in ?q=", () => {
    assert.match(ACTIONS, /redirect\(typed\s*\n?\s*\? `\/chats\/new\?q=\$\{encodeURIComponent\(typed\.slice\(0, 400\)\)\}`\s*\n?\s*: "\/chats\/new"\);/);
  });

  test("read BEFORE the draft is dropped, which is what removes it", () => {
    const i = ACTIONS.indexOf("const typed = store.chatDraft()?.question ?? \"\";");
    const j = ACTIONS.indexOf("store.dropChatDraft();");
    assert.ok(i !== -1 && j !== -1 && i < j);
  });

  test("and the box fills from it, as the refusal paths already relied on", () => {
    assert.match(PAGE, /initialQuestion=\{\(q \?\? ""\)\.slice\(0, 400\)\}/);
  });

  test("a fresh visit still opens empty", () => {
    assert.match(ACTIONS, /: "\/chats\/new"\);/, "no q, no prefill");
  });
});

describe("Ask says it is working", () => {
  test("the same wait card the rest of the app uses", () => {
    assert.match(FORM, /<SavingNote heading="Please wait while we evaluate your request\." sub=\{null\} \/>/);
    assert.match(FORM, /import \{ SavingNote \} from "@\/components\/SavingNote";/);
  });

  test("it sits with the Ask button, inside the form that posts", () => {
    const i = FORM.indexOf("<SavingNote");
    const j = FORM.indexOf('<button type="submit" className="fc-ask"');
    assert.ok(i !== -1 && j !== -1 && i < j, "useFormStatus only reports for its own form");
  });
});

describe("a refusal looks like a refusal on both screens", () => {
  test("Find Company uses the notice classes, not a bordered white card", () => {
    assert.doesNotMatch(PAGE, /className="card flat" style=\{\{ borderColor: "var\(--danger-border\)"/);
    assert.doesNotMatch(PAGE, /className="card flat" style=\{\{ borderColor: "var\(--warn-border/);
    assert.equal((PAGE.match(/className="notice notice-danger"/g) ?? []).length, 3);
    assert.equal((PAGE.match(/className="notice notice-warn"/g) ?? []).length, 2);
  });

  test("the same two classes /ask picks between", () => {
    assert.match(ASK, /notice notice-\$\{error === "inappropriate" \|\| error === "dating" \? "danger" : "warn"\}/);
  });

  test("and those classes actually carry a background", () => {
    const CSS = readFileSync(new URL("../../src/frontend/app/globals.css", import.meta.url), "utf8");
    assert.match(CSS, /\.notice-danger \{ background: var\(--danger-bg\)/);
    assert.match(CSS, /\.notice-warn   \{ background: var\(--warn-bg\)/);
  });
});
