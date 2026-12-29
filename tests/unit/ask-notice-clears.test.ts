/* PM 2026-12-29, the same class of bug on a second screen: "When the user
   starts retyping the question after the error message appears, then the
   error message should disappear the moment user starts retyping."

   /ask renders its notice from ?error= on the server, so it lived until
   the URL changed - which it does not while somebody is typing their next
   attempt.

   The two screens need the SAME component but not the same trigger:
   /ask's textarea is plain and uncontrolled, so a native input event is
   all it takes, while Find Company's box is React state whose mic writes
   straight to that state and fires no DOM event at all. ClearOnInput
   listens for both, which is why there is one component and not two.

   Run: node --test --experimental-strip-types tests/unit/ask-notice-clears.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const ASK = readFileSync(
  new URL("../../src/frontend/app/(app)/ask/page.tsx", import.meta.url), "utf8");
const CLEAR = readFileSync(
  new URL("../../src/frontend/components/ClearOnInput.tsx", import.meta.url), "utf8");
const FORM = readFileSync(
  new URL("../../src/frontend/app/(app)/chats/new/CreateChatForm.tsx", import.meta.url), "utf8");

describe("the Find a place notice clears when the question is rewritten", () => {
  test("the banner is wrapped", () => {
    const block = ASK.slice(ASK.indexOf("<ClearOnInput>"), ASK.indexOf("</ClearOnInput>"));
    assert.match(block, /\{error && \(/);
    assert.match(block, /role="alert"/);
  });

  test("from the shared component, not a second copy", () => {
    assert.match(ASK, /import \{ ClearOnInput \} from "@\/components\/ClearOnInput";/);
  });

  test("the box it watches is a plain uncontrolled textarea", () => {
    assert.match(ASK, /<textarea name="question" className="textarea"[^>]*defaultValue=/,
      "which is why a native input event is enough here");
  });
});

describe("one component, both kinds of change", () => {
  test("native input events, captured", () => {
    assert.match(CLEAR, /document\.addEventListener\("input", onNative, true\)/);
    assert.match(CLEAR, /tag === "TEXTAREA" \|\| tag === "INPUT"/,
      "a click on a checkbox is not a rewritten question");
  });

  test("and an announced change, for a box no DOM event reports", () => {
    assert.match(CLEAR, /window\.addEventListener\(FORM_INPUT_EVENT, onAnnounced\)/);
    assert.match(FORM, /import \{ FORM_INPUT_EVENT \} from "@\/components\/ClearOnInput";/);
    assert.match(FORM, /window\.dispatchEvent\(new Event\(FORM_INPUT_EVENT\)\)/);
  });

  test("both listeners are removed once it has cleared", () => {
    assert.match(CLEAR, /removeEventListener\(FORM_INPUT_EVENT, onAnnounced\)/);
    assert.match(CLEAR, /removeEventListener\("input", onNative, true\)/);
    assert.match(CLEAR, /if \(cleared\) return null;/);
  });
});
