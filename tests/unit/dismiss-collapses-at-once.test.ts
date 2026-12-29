/* PM 2026-12-29, two reports that turned out to be one thing.

   "After clicking Dismiss in the chatbot, the chat window collapses after a
   few seconds AND not immediately."
   "When user types and hits enter, the chat pane opens for a sec and auto
   collapses."

   WHETHER THE PANEL IS EXPANDED IS A PROPERTY OF THIS TAB, not of the
   account - and it was being read from the server, which cannot answer it:

     - `open` lives only in process memory. hydrateUserContent rebuilds the
       session with `open: false` hardcoded, so chatbotAsk sets open=true on
       the instance that served the ask, the revalidated render lands on
       another instance, and the panel shuts a second after it opened.
     - And a shut waited for chatbotToggleAction, which awaits
       mirrorIdle(8_000) before answering. That write is worth waiting for -
       the dismissal boundary decides what the next cold lambda rebuilds.
       The panel is not.

   The server value seeds the panel and nothing more. What the server still
   owns is the SESSION: the boundary, the messages, what My Queries shows.

   Run: node --test --experimental-strip-types tests/unit/dismiss-collapses-at-once.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const ACTIONS = readFileSync(
  new URL("../../src/frontend/lib/actions.ts", import.meta.url), "utf8");

describe("the panel is this tab's own", () => {
  test("the server value seeds it, and does not keep overruling it", () => {
    assert.match(CHAT, /const \[paneOpen, setPaneOpen\] = useState\(open\);/);
    assert.doesNotMatch(CHAT, /useEffect\(\(\) => \{ setPaneOpen\(open\); \}, \[open\]\);/,
      "re-syncing would reintroduce the collapse: the next render may be a "
      + "different instance, and hydration hardcodes open:false");
  });

  test("and that hardcoded false is really there - this is not a theory", () => {
    /* 2026-12-29: the rebuilt session now carries its REAL id when the
       persisted rows agree on one, so this looks for the rebuild by its
       guard rather than by the fallback id. `open: false` is the point:
       no instance can know whether this tab has the panel expanded. */
    const i = STORE.indexOf("if (live.length > 0 && !(d.chatbot[userId]?.messages.length)) {");
    assert.ok(i !== -1, "the rebuild branch is still there");
    assert.match(STORE.slice(i, i + 400), /open: false/);
    assert.match(STORE.slice(i, i + 400), /cs-\$\{userId\}-hydrated/,
      "and the fallback id when the rows name no single session");
  });

  test("nothing persists the open flag, so no instance can know it", () => {
    assert.doesNotMatch(STORE, /persistChatbotOpen/);
  });
});

describe("both gestures take effect on the gesture", () => {
  /* PM 2026-12-29, SECOND report: Dismiss took about twenty seconds.
     setPaneOpen(false) was inside the form's `action`, and a setState in
     an action is a TRANSITION update - React does not commit one until
     the transition finishes, which here is after mirrorIdle(8_000) and a
     revalidate. This file already documents the same trap for the
     textbox. A click handler is a discrete event and commits at once. */
  test("Dismiss shuts on the click, not inside the action", () => {
    assert.match(CHAT, /onClick=\{\(\) => setPaneOpen\(false\)\}/);
    assert.match(CHAT, /<form action=\{chatbotToggleAction\}>/,
      "the action is the plain server action again");
    const form = CHAT.slice(CHAT.indexOf("<form action={chatbotToggleAction}>"));
    assert.doesNotMatch(form.slice(0, 600), /setPaneOpen\(false\);\s*\n\s*await/,
      "a transition update cannot shut a panel now");
  });

  test("asking opens it on submit, which covers Enter and the send button", () => {
    assert.match(CHAT, /onSubmit=\{\(\) => setPaneOpen\(true\)\}/);
    const capsule = CHAT.slice(CHAT.indexOf("const capsule = ("));
    assert.ok(capsule.indexOf("onSubmit={() => setPaneOpen(true)}") < capsule.indexOf("echoQuestion(asked);"));
  });

  test("and the votes fill on the click too - the same trap, twice more", () => {
    assert.match(CHAT, /onClick=\{\(\) => setPicked\("like"\)\}/);
    assert.match(CHAT, /onClick=\{\(\) => setPicked\("dislike"\)\}/);
    assert.match(CHAT, /<form action=\{chatbotFeedbackAction\} style=\{\{ display: "inline-flex" \}\}>/);
  });

  test("the panel renders on the local flag or an echo in flight", () => {
    assert.match(CHAT, /if \(!paneOpen && !echoing\) return capsule;/);
  });
});

describe("what the server still owns is untouched", () => {
  test("the dismissal boundary is still awaited, not made fire-and-forget", () => {
    const fn = ACTIONS.slice(ACTIONS.indexOf("export async function chatbotToggleAction"));
    assert.match(fn.slice(0, 400), /await persist\.mirrorIdle\(8_000\);/,
      "what changed is when the PANEL shuts, not whether the write lands");
  });

  test("Dismiss still ends the session and records the boundary", () => {
    assert.match(STORE, /persist\.persistChatbotDismissed\(uid, nowIso\(\)\)/);
    assert.match(STORE, /s\.ended = true;/);
  });

  test("and a new question after a dismissal still starts a new session", () => {
    const fn = STORE.slice(STORE.indexOf("export async function chatbotAsk"));
    assert.match(fn.slice(0, 400), /if \(s\.ended\) s = \{ id: `cs-\$\{uid\}-\$\{Date\.now\(\)\}`, open: true, messages: \[\] \};/);
  });
});
