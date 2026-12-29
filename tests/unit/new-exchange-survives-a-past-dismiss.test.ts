/* PM 2026-12-29: "User types 'Hey' in the chatbot. The chatbot replies...
   And then both the user typed question and the response vanish."

   The guard that rebuilds a session from the database read:

     if (live.length > 0 && !(d.chatbot[userId]?.messages.length)
         && !d.chatbot[userId]?.ended)

   An instance that served a Dismiss keeps ended=true for the life of the
   process. The next question runs on whichever instance takes the POST -
   it starts a fresh session there and stores the exchange - but the
   re-render can land on the instance that still remembers the dismissal,
   and `!ended` then refused to load the new messages. The pane rendered
   empty and the exchange looked lost. It never was: it was in
   chatbot_messages the whole time.

   Run: node --test --experimental-strip-types tests/unit/new-exchange-survives-a-past-dismiss.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("a dismissal one instance remembers cannot swallow a new exchange", () => {
  test("the rebuild no longer consults the ended flag", () => {
    assert.match(STORE, /if \(live\.length > 0 && !\(d\.chatbot\[userId\]\?\.messages\.length\)\) \{/);
    assert.doesNotMatch(STORE, /&& !d\.chatbot\[userId\]\?\.ended\) \{/,
      "ended is a memory of one process, not a fact about the account");
  });

  test("the boundary still does the job the flag was there for", () => {
    /* `live` is the only thing protecting against a dismissed chat coming
       back, and it is enough: it excludes everything at or before the
       dismissal, whatever any instance remembers. */
    assert.match(STORE, /const live = dismissedAt\s*\n?\s*\? cbMessages\.filter\(\(m\) => m\.at > dismissedAt\)\s*\n?\s*: cbMessages;/);
  });

  test("so a dismissal with nothing after it rebuilds nothing", () => {
    /* live.length === 0 short-circuits the branch - the original bug
       (the old conversation reappearing after Dismiss) stays fixed. */
    assert.match(STORE, /if \(live\.length > 0 &&/);
  });

  test("the rebuilt session carries its real id when the rows agree", () => {
    assert.match(STORE, /const ids = new Set\(live\.map\(\(m\) => m\.sessionId\)\.filter\(\(x\): x is string => !!x\)\);/);
    assert.match(STORE, /id: ids\.size === 1 \? \[\.\.\.ids\]\[0\]! : `cs-\$\{userId\}-hydrated`,/,
      "so votes and My Queries line up with the session they belong to");
  });

  test("the in-memory prune that sets the flag is unchanged", () => {
    /* It is still right: an instance holding pre-dismissal messages must
       drop them. What was wrong was treating its leftover flag as a
       reason to ignore the database. */
    assert.match(STORE, /mem\.messages = mem\.messages\.filter\(\(m\) => m\.at > dismissedAt\);/);
    assert.match(STORE, /if \(mem\.messages\.length === 0\) mem\.ended = true;/);
  });
});
