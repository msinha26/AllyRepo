/* PM 2026-12-26: every question/comment a user types in any textbox is
   persisted in the database - strict (throwing, retried) and awaited before
   the action responds, so a lambda freeze cannot lose it.
   Run: node --test tests/unit/textbox-persistence.test.ts */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const ACTIONS = read("src/frontend/lib/actions.ts");
const PERSIST = read("src/frontend/lib/persist.ts");

const bodyOf = (name: string) => {
  const i = ACTIONS.indexOf(`export async function ${name}`);
  assert.ok(i >= 0, name);
  return ACTIONS.slice(i, ACTIONS.indexOf("export async function", i + 10));
};

describe("every textbox submit path persists strictly", () => {
  test("ask screen (askAction) -> requests row, strict + retried", () => {
    const b = bodyOf("askAction");
    assert.match(b, /persist\.persistRequestStrict\(request\)/);
    assert.match(b, /attempt < 3 && !ok/);
  });
  test("Find Company (createChatAction/confirmChatAction) -> chat_drafts + requests, strict", () => {
    assert.match(bodyOf("confirmChatAction"), /persist\.persistRequestStrict\(request\)/);
    const STORE = read("src/frontend/lib/store.ts");
    assert.match(STORE, /persist\.persistChatDraftStrict\(uid, draft\)/);
  });
  test("home chatbot textbox (chatbotAskAction) -> chatbot_messages, strict + retried", () => {
    const b = bodyOf("chatbotAskAction");
    assert.match(b, /persist\.persistChatbotMessageStrict\(/);
    assert.match(b, /attempt < 3 && !ok/);
    assert.match(PERSIST, /export async function persistChatbotMessageStrict\(/);
  });
  test("thread reply box (sendMessageAction) -> messages row, strict + retried", () => {
    const b = bodyOf("sendMessageAction");
    assert.match(b, /persist\.persistMessageStrict\(sent\.message\)/);
    assert.match(b, /attempt < 3 && !ok/);
  });
  test("bookmark note box -> saved_picks.note via the awaited mirror (mirrorIdle 8s)", () => {
    const b = bodyOf("feedbackAction");
    assert.match(b, /mirrorIdle\(8_000\)/);
    assert.match(PERSIST, /export async function persistSavedPickNote\(/);
  });
});
