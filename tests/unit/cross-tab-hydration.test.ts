/* PM 2026-12-25, constitutional audit: switching tabs (any order) must never
   make a page's data vanish. On Netlify a tab switch can land on a COLD
   lambda whose in-memory store is empty, so every tab's data must be
   persisted AND hydrated back. Pinned here:
     - requests/threads/messages are persisted with app_key + pin fields,
     - hydrateUserContent reads them back strictly (skipping home-list ids),
     - Ask / "Yes, I agree" land on My Queries (/chats), which renders the
       question with area + preference pins.
   Run: node --test tests/unit/cross-tab-hydration.test.ts */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const SCHEMA = read("supabase/schema.sql");
const PERSIST = read("src/frontend/lib/persist.ts");
const STORE = read("src/frontend/lib/store.ts");
const ACTIONS = read("src/frontend/lib/actions.ts");
const QL = read("src/frontend/app/(app)/chats/QuestionsList.tsx");

describe("schema carries app_key + the pin fields (user must run the ALTERs; reads degrade safely)", () => {
  test("requests app_key + prefs/audience/budget/radius/summary/session pins", () => {
    for (const col of ["app_key text", "prefs jsonb", "audience text", "budget_minor integer",
      "radius_km numeric", "summary text", "session_id text"]) {
      assert.ok(SCHEMA.includes(`requests add column if not exists ${col}`), `requests ${col}`);
    }
  });
  test("users/threads/messages carry app_key for the uuid->demo-id mapping", () => {
    assert.ok(SCHEMA.includes("users add column if not exists app_key text"));
    assert.ok(SCHEMA.includes("threads add column if not exists app_key text"));
    assert.ok(SCHEMA.includes("threads add column if not exists request_app_key text"));
    assert.ok(SCHEMA.includes("messages add column if not exists app_key text"));
    assert.ok(SCHEMA.includes("messages add column if not exists thread_app_key text"));
  });
});

describe("write side persists the pin fields", () => {
  test("requestRow writes app_key + prefs + the rest", () => {
    const fn = PERSIST.slice(PERSIST.indexOf("export function requestRow"));
    assert.match(fn, /app_key: req\.id/);
    assert.match(fn, /prefs: req\.prefs \? JSON\.stringify\(req\.prefs\) : null/);
    assert.match(fn, /budget_minor: req\.budgetMinor/);
    assert.match(fn, /session_id: req\.sessionId/);
  });
  test("persistUser / persistThread / persistMessage(Strict) write app_key", () => {
    assert.match(PERSIST, /app_key: user\.id/);
    assert.match(PERSIST, /app_key: thread\.id/);
    assert.match(PERSIST, /app_key: msg\.id/);
  });
});

describe("strict readers exist for the ledger", () => {
  test("fetchRequestsForUserStrict / fetchThreadsForRequestsStrict / fetchMessagesForThreadsStrict", () => {
    assert.match(PERSIST, /export async function fetchRequestsForUserStrict\(/);
    assert.match(PERSIST, /export async function fetchThreadsForRequestsStrict\(/);
    assert.match(PERSIST, /export async function fetchMessagesForThreadsStrict\(/);
    const req = PERSIST.slice(PERSIST.indexOf("export async function fetchRequestsForUserStrict"));
    assert.match(req, /sbSelectStrict\(\s*"requests"/);
    assert.match(req, /order=created_at\.desc/);
  });
});

describe("hydrateUserContent restores the ledger on a cold lambda", () => {
  const hyd = STORE.slice(STORE.indexOf("export async function hydrateUserContent"));
  test("requests are read strictly with retries", () => {
    assert.match(hyd, /persist\.fetchRequestsForUserStrict\(userId\)/);
  });
  test("home-list requests ARE hydrated now - WITH their persisted picks (PM 2026-12-26)", () => {
    assert.ok(!/if \(isHomeListRequest\(r\.id\)\) continue;/.test(hyd), "no skip anymore - see the 12-26 describe below");
  });
  test("in-process rows win", () => {
    assert.match(hyd, /if \(d\.requests\.some\(\(x\) => x\.id === r\.id\)\) continue;/);
  });
  test("threads and messages follow their requests", () => {
    assert.match(hyd, /persist\.fetchThreadsForRequestsStrict\(appKeys\)/);
    assert.match(hyd, /persist\.fetchMessagesForThreadsStrict\(dbThreads\.map\(\(t\) => t\.id\)\)/);
    assert.match(hyd, /d\.threads\.push\(/);
    assert.match(hyd, /d\.messages\.push\(/);
  });
  test("hydrated requests carry prefs so the pins render", () => {
    assert.match(hyd, /prefs: r\.prefs/);
  });
});

describe("Ask lands on My Queries with the question + pins", () => {
  test("askAction redirects to /chats (not /ask/sent)", () => {
    const fn = ACTIONS.slice(ACTIONS.indexOf("export async function askAction"));
    const end = fn.indexOf("export async function", 10);
    const body = fn.slice(0, end);
    assert.match(body, /redirect\("\/chats"\)/);
    assert.ok(!/redirect\(`\/ask\/sent/.test(body), "askAction no longer redirects to the confirmation screen");
  });
  test("confirmChatAction: 'Yes, I agree' lands on /chats", () => {
    const fn = ACTIONS.slice(ACTIONS.indexOf("export async function confirmChatAction"));
    assert.match(fn, /redirect\("\/chats"\)/);
    assert.ok(!/redirect\(`\/ask\/sent/.test(fn), "confirmChatAction no longer redirects to /ask/sent");
  });
  test("My Queries renders the question with area pins and preference pins below it", () => {
    assert.match(QL, /q\.areaNames\.map/);
    assert.match(QL, /q\.prefLabels\.map/);
    assert.match(QL, /aria-label="Areas and preferences this was posted with"/);
  });
});

describe("PM 2026-12-26: the curation a person already saw is served again on a cold lambda", () => {
  const SCHEMA2 = read("supabase/schema.sql");
  const PERSIST2 = read("src/frontend/lib/persist.ts");
  const STORE2 = read("src/frontend/lib/store.ts");
  test("picks carry app_key + place_id (schema + all write paths)", () => {
    assert.ok(SCHEMA2.includes("picks add column if not exists app_key text"));
    assert.ok(SCHEMA2.includes("picks add column if not exists place_id text"));
    assert.ok((PERSIST2.match(/app_key: (?:p\.id|pick\.id|pickId)/g) ?? []).length >= 4, "persistCuration + feedback/saved + ensure all write app_key");
  });
  test("fetchPicksForRequestsStrict reads picks by request app keys", () => {
    assert.match(PERSIST2, /export async function fetchPicksForRequestsStrict\(/);
    assert.match(PERSIST2, /select=app_key,request_id,rank,name,reason,place_id/);
  });
  test("hydration no longer skips home-list requests and attaches their persisted picks", () => {
    const hyd = STORE2.slice(STORE2.indexOf("export async function hydrateUserContent"));
    assert.ok(!/if \(isHomeListRequest\(r\.id\)\) continue;/.test(hyd), "home-list ids hydrate too");
    assert.match(hyd, /persist\.fetchPicksForRequestsStrict\(appKeys\)/);
    assert.match(hyd, /r\.picks = picksByRequest\.get\(r\.id\) \?\? \[\]/);
    assert.match(hyd, /saved: d\.savedPickIds\.includes\(p\.id\)/);
  });
});
