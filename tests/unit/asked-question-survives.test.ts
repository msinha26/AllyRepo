/* PM 2026-12-29: "Ensure that the question user typed for my company or to
   find a house, all of them are persisted and hydrated."

   The QUESTION was already safe on both paths - askAction (ask locals /
   housing) and confirmChatAction (Find Company) each write the requests
   row strictly, awaited and retried three times.

   What was NOT safe was what happened to it. Both notify paths read:

     const outcome = store.matchHelpers(req);
     await persist.mirrorIdle(8_000);          // flush
     req.status = ... "notifying" : "no_match" // AFTER the flush

   The status was assigned after everything had been flushed and then
   never written at all, so the row kept the status it was created with.
   The question survived a cold lambda; the fact that locals had been
   notified did not - My Queries showed the wrong outcome for it, and
   Home's card pointed at /chats instead of the people who were asked.

   Run: node --test --experimental-strip-types tests/unit/asked-question-survives.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const A = readFileSync(new URL("../../src/frontend/lib/actions.ts", import.meta.url), "utf8");
const P = readFileSync(new URL("../../src/frontend/lib/persist.ts", import.meta.url), "utf8");

const fn = (name: string) => {
  const i = A.indexOf(`export async function ${name}(`);
  assert.ok(i !== -1, `${name} exists`);
  const j = A.indexOf("\nexport ", i + 10);
  return A.slice(i, j === -1 ? undefined : j);
};

describe("the question itself is written strictly on every path", () => {
  for (const name of ["askAction", "confirmChatAction"]) {
    test(`${name} writes requests strictly, retried`, () => {
      const body = fn(name);
      assert.match(body, /await persist\.persistRequestStrict\(/);
      assert.match(body, /attempt < 3/, "a single try is not a guarantee");
    });
  }
});

describe("and so is what became of it", () => {
  for (const [name, v] of [["askLocalsAction", "req"], ["askLocalsAboutListAction", "request"]] as const) {
    test(`${name} persists the notified status`, () => {
      const body = fn(name);
      assert.match(body, new RegExp(`await persist\\.persistRequestStrict\\(${v}\\)`),
        "the status was set and never written");
      assert.match(body, /attempt < 3/);
    });

    test(`${name} sets the status BEFORE the write, not after the flush`, () => {
      const body = fn(name);
      const set = body.indexOf(`${v}.status = outcome.notified.length`);
      const write = body.indexOf("persistRequestStrict");
      assert.ok(set !== -1 && write !== -1 && set < write,
        "a write that runs before the assignment carries the old status");
    });
  }
});

describe("the rest of the ledger: everything written is read back", () => {
  test("no table is written and then never hydrated", () => {
    const written = new Set(
      [...P.matchAll(/sb(?:Insert|Upsert|UpsertStrict|UpsertIgnoreStrict|Update|Delete|DeleteStrict)\(\s*"([a-z_]+)"/g)]
        .map((m) => m[1]!));
    const read = new Set(
      [...P.matchAll(/sbSelect(?:Strict)?\(\s*"([a-z_]+)"/g)].map((m) => m[1]!));
    /* thread_participants has no standalone reader: it is hydrated as a
       nested select inside the threads fetch, which a table-name grep
       cannot see. Pinned explicitly so it is not mistaken for a gap. */
    assert.match(P, /thread_participants\(user_id,role,users\(app_key\)\)/);
    read.add("thread_participants");
    const missing = [...written].filter((t) => !read.has(t)).sort();
    assert.deepEqual(missing, [], `written but never read back: ${missing.join(", ")}`);
  });

  test("the draft survives too, before it is ever confirmed", () => {
    assert.match(P, /sbUpsertStrict\("chat_drafts"/);
    assert.match(P, /sbSelect(?:Strict)?\(\s*\n?\s*"chat_drafts"/);
  });
});
