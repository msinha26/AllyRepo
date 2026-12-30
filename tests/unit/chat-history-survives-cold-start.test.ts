/* PM 2026-12-29, the last gap in the ledger.

   db().chatbotHistory is process memory. chatbot_sessions is keyed by
   user_id - ONE row per person, not per session - and a chatbot message
   carried no session id, so an individual conversation was never
   persisted at all. After a cold lambda chatbotSessionById could not find
   a dismissed session, and My Queries showed its row with "0 exchanges"
   while every message was still sitting in chatbot_messages.

   Nothing was ever lost. Nothing said which conversation the messages
   belonged to.

   Run: node --test --experimental-strip-types tests/unit/chat-history-survives-cold-start.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const STORE = r("src/frontend/lib/store.ts");
const PERSIST = r("src/frontend/lib/persist.ts");
const ACTIONS = r("src/frontend/lib/actions.ts");
const SCHEMA = r("supabase/schema.sql");
const MIGRATION = r("supabase/migrations/20261229_chatbot_messages_session_id.sql");

describe("a message says which conversation it belongs to", () => {
  test("the column exists, in the schema and as a migration", () => {
    for (const sql of [SCHEMA, MIGRATION]) {
      assert.match(sql, /alter table if exists chatbot_messages\s*\n?\s*add column if not exists session_id text;/);
    }
    assert.match(MIGRATION, /chatbot_messages_session_idx/, "and an index to group by it");
  });

  test("both writers carry it - the mirrored one and the strict one", () => {
    assert.equal((PERSIST.match(/session_id: msg\.sessionId \?\? null,/g) ?? []).length, 2);
    assert.match(STORE, /persist\.persistChatbotMessage\(uid, \{ \.\.\.msg, sessionId: s\.id \}\)/);
    /* PM 2026-12-30: this line used to pin the strict write's FIVE named
       fields - and those five fields were the bug. The call is an upsert
       by id running after the mirror has written the full row, so naming
       a subset overwrote the rest: 0 of 168 rows kept a request_app_key,
       and sources and why_suggested went the same way. It spreads the
       message now, so the next column added cannot be forgotten here. */
    assert.match(ACTIONS, /persistChatbotMessageStrict\(store\.actingUserId\(\), \{\s*\n\s*\.\.\.m, sessionId: s\.id,/,
      "the strict write carries the whole message, session id included");
  });

  test("and the reader brings it back", () => {
    assert.match(PERSIST, /select=app_key,role,text,sources,why_suggested,request_app_key,session_id,created_at/);
    assert.match(PERSIST, /sessionId: r\.session_id \? String\(r\.session_id\) : null,/);
  });
});

describe("ended sessions rebuild from those rows", () => {
  test("grouped by session, and only the ones the dismissal ended", () => {
    /* PM 2026-12-30: the dismissal boundary still decides what is history
       - but a row with NO session id is no longer dropped. It used to be,
       and the comment said so: "rows written before this column existed
       have none, and they stay where the boundary alone puts them."
       Nowhere is where that put them, so a whole conversation from before
       the column was added vanished from "Answered by Ally" on a cold
       lambda. It is grouped by its request instead. */
    assert.match(STORE, /if \(m\.at > dismissedAt\) continue;/,
      "live messages are still handled separately");
    assert.match(STORE, /const key = m\.sessionId \?\? \(m\.requestId \? `cs-req-\$\{m\.requestId\}` : null\);/,
      "a row with no session id is grouped by the request its exchange belongs to");
    assert.match(STORE, /const bySession = new Map<string, typeof cbMessages>\(\);/);
    assert.match(STORE, /ended: true,/);
  });

  test("a session already in memory is not duplicated", () => {
    assert.match(STORE, /if \(mine\.some\(\(h\) => h\.id === sid\)\) continue;/);
  });

  test("chatbotSessionById still prefers the history copy", () => {
    const fn = STORE.slice(STORE.indexOf("export function chatbotSessionById"));
    assert.match(fn.slice(0, 600), /chatbotHistory \?\?= \{\}\)\[uid\] \?\? \[\]\)\.find\(\(s\) => s\.id === sessionId\)/);
  });
});

describe("picks are not evidence that Ally answered", () => {
  test("the engagement test no longer counts them", () => {
    const fn = STORE.slice(STORE.indexOf("export function myQuestions()"));
    assert.doesNotMatch(fn.slice(0, 3200), /if \(r\.picks\.length > 0 \|\|/,
      "the pipeline attaches places to any text - 'jashdsjdhr' came back with five");
    assert.match(fn.slice(0, 3200), /if \(r\.answer && r\.answer\.length > 0\) return true;/);
    assert.match(fn.slice(0, 3200), /inSession\.some\(\(m\) => m\.requestId === r\.id\)/,
      "a chat message carrying the id is written only when the answer went back");
  });
});
