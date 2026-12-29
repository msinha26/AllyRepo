/* PM 2026-12-29, two observations on the home chatbot.

   ONE. "User typed test. test appeared after enter after 3-4 seconds along
   with Ally response." Expected: the typed text appears at once, with Ally
   saying it is thinking.

   The pane's gate was `if (!open && !thinking) return capsule`, and
   `thinking` means the last echoed message is the PERSON'S - an answer is
   still owed. A question the refusal answers on the spot echoes TWO
   messages, question and refusal, so the last is Ally's and `thinking` is
   false. With the pane shut the echo was computed and never rendered.

   TWO. "A prior question / response was visible too in the opened chat
   pane" - after a Dismiss that ended that session. Dismiss clears the
   session on the instance that served it and writes dismissed_at; a
   different warm instance still held the old conversation, and the
   hydration guard protected exactly the state the person had just ended.

   Run: node --test --experimental-strip-types tests/unit/chat-echo-and-dismiss.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("what the person typed appears the moment they send it", () => {
  test("the pane opens on ANY echo, not only while an answer is owed", () => {
    assert.match(CHAT, /const echoing = shown\.length > messages\.length;/);
    assert.match(CHAT, /if \(!paneOpen && !echoing\) return capsule;/);
  });

  test("thinking is still the narrower thing - a question with no answer yet", () => {
    assert.match(CHAT, /const thinking = echoing && shown\[shown\.length - 1\]\?\.role === "user";/,
      "the dots must not show beside an answer that has already arrived");
  });

  test("the echo is dispatched BEFORE the server is awaited", () => {
    const body = CHAT.slice(CHAT.indexOf("const capsule = ("));
    assert.ok(body.indexOf("echoQuestion(asked)") < body.indexOf("await chatbotAskAction"),
      "otherwise the first paint waits on the round trip");
  });

  test("and the dots render while it is thinking", () => {
    assert.match(CHAT, /\{thinking && \(/);
  });
});

describe("Dismiss ends the session, on every instance", () => {
  test("the persisted boundary is applied to what this process holds", () => {
    assert.match(STORE, /mem\.messages = mem\.messages\.filter\(\(m\) => m\.at > dismissedAt\);/);
    assert.match(STORE, /if \(mem\.messages\.length === 0\) mem\.ended = true;/);
  });

  test("it is applied whether or not the rebuild guard would have run", () => {
    const i = STORE.indexOf("if (dismissedAt) {\n    const mem = d.chatbot[userId];");
    const j = STORE.indexOf("if (live.length > 0 &&");
    assert.ok(i !== -1 && i < j,
      "pruning must happen BEFORE the guard that skips when memory is non-empty");
  });

  test("the messages are not deleted - My Queries still shows the whole Q&A", () => {
    assert.doesNotMatch(STORE, /deleteChatbotMessages/);
    assert.match(STORE, /persist\.persistChatbotDismissed\(uid, nowIso\(\)\)/,
      "a dismissal records a boundary, it does not erase anything");
  });

  test("reopening after a dismiss is a NEW session", () => {
    assert.match(STORE, /if \(s\.ended\) \{\s*\n\s*db\(\)\.chatbot\[uid\] = \{ id: `cs-\$\{uid\}-\$\{Date\.now\(\)\}`, open: true, messages: \[\] \};/);
  });
});
