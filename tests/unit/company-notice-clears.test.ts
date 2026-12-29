/* PM 2026-12-29: "When the user types anything in the 'Find Company'
   textbox or speaks anything, the error message displayed previously for a
   previous text entry via typing or speech to text... should disappear
   from the screen."

   The notices are rendered by the SERVER page from ?error= in the URL, so
   they lived until the URL changed - which it does not do while somebody
   is typing their next attempt. The person was left reading a refusal of
   something they had already replaced.

   Run: node --test --experimental-strip-types tests/unit/company-notice-clears.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const d = (f: string) => readFileSync(
  new URL(`../../src/frontend/app/(app)/chats/new/${f}`, import.meta.url), "utf8");
const PAGE = d("page.tsx");
const FORM = d("CreateChatForm.tsx");
const CLEAR = readFileSync(
  new URL("../../src/frontend/components/ClearOnInput.tsx", import.meta.url), "utf8");

describe("the refusal goes when the question changes", () => {
  test("every notice is inside the clearing wrapper, not just one", () => {
    const block = PAGE.slice(PAGE.indexOf("<ClearOnInput>"), PAGE.indexOf("</ClearOnInput>"));
    for (const e of ["dating", "garbage", "inappropriate", "notcompany", "barred"]) {
      assert.match(block, new RegExp(`error === "${e}"`), `the ${e} notice must clear too`);
    }
  });

  test("the notices are still server-rendered from the URL", () => {
    assert.match(PAGE, /const \{ req: reqId, draft: draftId, error, q, why \} = await searchParams;/,
      "only their lifetime became a client concern");
  });

  test("the wrapper hides on the first change and stops listening", () => {
    /* 2026-12-29: the handler is named onAnnounced now - the component is
       shared with /ask, which needs a native-input listener beside it. */
    assert.match(CLEAR, /window\.addEventListener\(FORM_INPUT_EVENT, onAnnounced\)/);
    assert.match(CLEAR, /if \(cleared\) return;/, "the listener drops itself");
    assert.match(CLEAR, /if \(cleared\) return null;/);
  });
});

describe("typing AND speech both count", () => {
  test("typing announces it", () => {
    assert.match(FORM, /onChange=\{\(e\) => \{ setQuestion\(e\.target\.value\); announceInput\(\); \}\}/);
  });

  test("the mic announces it too - this is the half a DOM listener would miss", () => {
    assert.match(FORM, /onTranscript=\{\(t\) => \{ setQuestion\(\(q\) => \(q \? `\$\{q\} \$\{t\}` : t\)\); announceInput\(\); \}\}/,
      "the transcript is written to React state and fires no input event");
  });

  test("the event name has one definition, shared by both sides", () => {
    assert.match(CLEAR, /export const FORM_INPUT_EVENT = "ally:form-input";/);
    assert.match(FORM, /import \{ FORM_INPUT_EVENT \} from "@\/components\/ClearOnInput";/);
  });

  test("announcing cannot throw where there is no window", () => {
    assert.match(FORM, /try \{ window\.dispatchEvent\(new Event\(FORM_INPUT_EVENT\)\); \} catch/);
  });
});
