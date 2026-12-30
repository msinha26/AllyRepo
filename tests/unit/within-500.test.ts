/* PM 2026-12-30, a four-turn exchange with four separate faults.

     "any place possible within 500?"
       -> answered about 50 km (not even the number typed)
     "i meant within a budget of 500"
       -> cited askfilo.com - a HOMEWORK ANSWER SITE - and reported its
          "Rs 490 plan" as though it were about Anand
     "give me the list of such places"
       -> THE SAME ANSWER AGAIN, with five "Best Places in Anand" pages
          attached that the answer never mentions
     "give me the names"
       -> "I don't have a reliable answer for that right now"

   Measured before fixing: "give me the names" went to Brave as literally
   "give me the names Anand". The irony is that the turn before had cited
   five pages that ARE lists of place names.

   Run: node --test --experimental-strip-types tests/unit/within-500.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { isNotACredibleSource, sanitizeResults } from "../../src/frontend/lib/webSearch.ts";
import { expandsThePrevious, resolveFollowUp } from "../../src/frontend/lib/cityAnswer.ts";
import { clarifyTheUnit, limitWithoutAUnit } from "../../src/frontend/lib/chatbot.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const STORE = read("src/frontend/lib/store.ts");
const V18 = read("src/frontend/lib/prompts/chatbot-city-answer.v18.md");
const COMPOSE = read("src/frontend/lib/prompts/compose.ts");

describe("1. a homework site is not a source about a city", () => {
  test("the reported URL is refused", () => {
    assert.ok(isNotACredibleSource(
      "https://askfilo.com/user-question-answers-smart-solutions/you-have-rs-500-to-spend-make-a-budget"));
  });

  test("and the rest of that kind, subdomains included", () => {
    for (const u of ["https://www.brainly.in/question/123", "https://doubtnut.com/x",
                     "https://sub.chegg.com/y", "https://www.coursehero.com/z",
                     "https://byjus.com/anand", "https://www.scribd.com/doc/1"]) {
      assert.ok(isNotACredibleSource(u), `${u} must not answer a city question`);
    }
  });

  test("but ordinary sources are untouched - this is a denylist, not an allowlist", () => {
    for (const u of ["https://www.tripadvisor.in/Anand", "https://gujarattourism.com/anand",
                     "https://timesofindia.indiatimes.com/x", "https://www.reddit.com/r/india/x",
                     "https://anand.nic.in/"]) {
      assert.ok(!isNotACredibleSource(u), `${u} must still be usable`);
    }
  });

  test("a local answering on a forum is NOT demoted - the PM declined that", () => {
    assert.ok(!isNotACredibleSource("https://www.quora.com/What-is-Anand-like"));
    assert.ok(!isNotACredibleSource("https://www.reddit.com/r/Gujarat/comments/x"));
  });

  test("a malformed URL is refused rather than guessed at", () => {
    assert.ok(isNotACredibleSource("not a url"));
  });

  test("it is dropped BEFORE the model sees it, not filtered out of citations after", () => {
    const raw = { web: { results: [
      { url: "https://askfilo.com/q/1", title: "You have Rs 500 to spend", description: "budget exercise" },
      { url: "https://gujarattourism.com/anand", title: "Anand", description: "places" },
    ] } };
    const out = sanitizeResults(raw, 10);
    assert.equal(out.length, 1, "the homework result never reaches the results block");
    assert.equal(out[0].url, "https://gujarattourism.com/anand");
  });
});

describe("2. five hundred WHAT", () => {
  test("a limit with no unit is asked about, not guessed", () => {
    assert.equal(limitWithoutAUnit("any place possible within 500?"), "500");
    assert.equal(limitWithoutAUnit("anything under 500"), "500");
    assert.equal(limitWithoutAUnit("places within 1000"), "1000");
  });

  test("but a limit that SAYS which way is answered as asked", () => {
    for (const q of ["i meant within a budget of 500", "within 500 km", "under Rs 500",
                     "places within ₹500", "within 30 minutes", "under 500 rupees",
                     "cafes within 2 km"]) {
      assert.equal(limitWithoutAUnit(q), null, `${JSON.stringify(q)} names its unit`);
    }
  });

  test("the question names both readings, so it can be answered with one word", () => {
    assert.equal(clarifyTheUnit("500"),
      "Do you mean within ₹500, or within 500 km? Tell me which and I will look it up.");
  });

  test("and it is asked BEFORE any search runs", () => {
    const ask = STORE.indexOf("const n = limitWithoutAUnit(question);");
    assert.ok(ask !== -1);
    assert.ok(ask < STORE.indexOf("const sourcedAnswer = async"),
      "guessing wrong costs a search and produces a confident wrong answer");
  });
});

describe("3. 'give me the names' - of what", () => {
  const history = [
    { role: "user" as const, text: "any place possible within 500?" },
    { role: "ally" as const, text: "Within 50 km of Anand you can visit the Thol Bird Sanctuary." },
    { role: "user" as const, text: "i meant within a budget of 500" },
    { role: "ally" as const, text: "Within a ₹500 budget you could have breakfast, a film and a snack." },
  ];

  test("a message that only points back is recognised", () => {
    for (const q of ["give me the names", "give me the list of such places", "list them",
                     "name those", "which ones?", "show me the list"]) {
      assert.ok(expandsThePrevious(q), `${JSON.stringify(q)} carries no subject of its own`);
    }
  });

  test("but one that names its subject is answered, never queried", () => {
    for (const q of ["what are the names of Amul products",
                     "give me the names of good schools",
                     "list of hospitals in Anand"]) {
      assert.ok(!expandsThePrevious(q), `${JSON.stringify(q)} says what it wants`);
    }
  });

  test("so it is searched with the topic, not as itself", () => {
    const q = resolveFollowUp("give me the names", history);
    assert.notEqual(q, "give me the names",
      "it was going to Brave as 'give me the names Anand', which can return nothing");
    assert.match(q, /budget of 500/, "the previous question is carried forward");
  });
});

describe("4. the prompt's own half: citations and repetition", () => {
  test("cite only what you drew on", () => {
    assert.match(V18, /12\. CITE ONLY THE SOURCES YOU ACTUALLY DREW ON/);
    assert.match(V18, /If you used nothing from a result, LEAVE IT OUT/);
    assert.match(V18, /One good source is a better answer than five decorative ones/);
  });

  test("never serve the same answer twice", () => {
    assert.match(V18, /13\. NEVER SERVE THE SAME ANSWER TWICE/);
    assert.match(V18, /repeating it is the one reply guaranteed to\s*\n?\s*be wrong/);
    assert.match(V18, /that\s*\n?\s*is all these sources give me/);
  });

  test("the live pointer is v18, and v17 is left untouched", () => {
    assert.match(COMPOSE, /export const CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v18\.md";/);
    const v17 = read("src/frontend/lib/prompts/chatbot-city-answer.v17.md");
    assert.ok(!/NEVER SERVE THE SAME ANSWER TWICE/.test(v17),
      "a change to a prompt is a new version, never an edit in place (PRD 12.8)");
  });

  test("v18 still carries both shared blocks", () => {
    assert.match(V18, /\{\{_guardrails\.md\}\}/);
    assert.match(V18, /\{\{_voice\.md\}\}/);
  });
});


/* PM 2026-12-30: "Questions to Ally chatbot and responses is not visible
   under Queries -> Answered by Ally. They were visible earlier."

   The tab showed 0 while All showed 7 - and two of those seven ("Why does
   the sun shine?", "how does this ally system work?") are plainly chatbot
   questions, listed as "Posted to locals in your city".

   isChatbot read ONE field: requests.session_id. It is set when the row is
   written and NULL on every row written before the chatbot began sending
   it, so a historical question loses its identity the moment it is
   hydrated rather than remembered - which is precisely why they were
   "visible earlier" and are not now. Same family as every other
   in-process-memory-read-as-truth bug on this app. */
describe("a chatbot question stays a chatbot question after hydration", () => {
  test("either signal is enough - the session id OR the message link", () => {
    assert.match(STORE, /isChatbot: r\.sessionId != null \|\| byRequest\.length > 0,/);
  });

  test("the link is the message's own requestId, which is mirrored beside it", () => {
    assert.match(STORE, /export function chatbotMessagesForRequest\(requestId: string\): ChatbotMessage\[\]/);
    assert.match(STORE, /if \(m\.requestId === requestId\)/);
    const persist = read("src/frontend/lib/persist.ts");
    assert.match(persist, /request_app_key: msg\.requestId \?\? null,/,
      "written on the same mirror pass, so the link survives on its own");
  });

  test("a dismissed session keeps its messages only in the history copy", () => {
    const fn = STORE.slice(STORE.indexOf("export function chatbotMessagesForRequest"),
      STORE.indexOf("export function chatbotSessionById"));
    assert.match(fn, /db\(\)\.chatbotHistory/);
    assert.match(fn, /db\(\)\.chatbot\[uid\]/, "and the live one");
    assert.match(fn, /!out\.some\(\(x\) => x\.id === m\.id\)/, "without counting one twice");
  });

  test("and the Q&A still renders when the session id does not resolve", () => {
    assert.match(STORE, /chatbotMessages: \(cbSession\?\.messages \?\? byRequest\)\.map/);
  });

  test("the fallback is only consulted when the session is actually missing", () => {
    assert.match(STORE, /const byRequest = cbSession \? \[\] : chatbotMessagesForRequest\(r\.id\);/);
  });
});

/* The half of the "Answered by Ally" fix that the first attempt missed.

   chatbotMessagesForRequest searches memory - but the historical messages
   were never IN memory. This loop skipped any row with no session id, and
   its own comment admitted it: "rows written before this column existed
   have none, and they stay where the boundary alone puts them." Nowhere
   is where that put them. So after a dismissal, a conversation from
   before the column was added did not exist at all on a cold lambda, and
   a fix that reads memory could never find it.

   Circular, and caught by asking whether the data the link needs is
   actually loaded rather than assuming it. */
describe("the messages are actually in memory for the link to find", () => {
  test("a row with no session id is grouped by its request, not dropped", () => {
    assert.match(STORE, /const key = m\.sessionId \?\? \(m\.requestId \? `cs-req-\$\{m\.requestId\}` : null\);/);
    assert.match(STORE, /if \(!key\) continue;/);
  });

  test("and the blanket skip on a missing session id is gone", () => {
    const code = STORE.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/if \(!m\.sessionId \|\| m\.at > dismissedAt\) continue;/.test(code),
      "that single condition is the whole bug");
    assert.match(code, /if \(m\.at > dismissedAt\) continue;/, "the dismissal boundary still holds");
  });

  test("a row with neither id is still left out - there is nothing to group it by", () => {
    assert.match(STORE, /A row with neither id is the only one left out/);
  });
});

/* THE ACTUAL ROOT CAUSE, found from the data rather than from reading.
   PM 2026-12-30 ran the counts:

     chatbot_messages: 168 total, 126 with_session, 0 with_request
     requests:          98 total,  43 with_session

   ZERO of 168 messages carry a request_app_key. Two attempts at fixing
   "Answered by Ally" through that link could not possibly have worked,
   and did not.

   The cause is one call. chatbotAskAction re-saves the last two messages
   STRICTLY, for durability (PM 2026-12-26) - and it listed five fields:
   id, role, text, at, sessionId. persistChatbotMessageStrict is an UPSERT
   BY ID, and it runs AFTER the fire-and-forget mirror has written the
   full row. So it overwrote it, nulling request_app_key, sources and
   why_suggested on every single exchange. */
describe("the strict write saves the message, not five of its fields", () => {
  const ACTIONS = read("src/frontend/lib/actions.ts");

  test("the whole message is spread, so a new column cannot be forgotten", () => {
    assert.match(ACTIONS, /await persist\.persistChatbotMessageStrict\(store\.actingUserId\(\), \{\s*\n\s*\.\.\.m, sessionId: s\.id,\s*\n\s*\}\);/);
  });

  test("and the field-by-field copy that destroyed three columns is gone", () => {
    const code = ACTIONS.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/id: m\.id, role: m\.role, text: m\.text, at: m\.at, sessionId: s\.id,/.test(code));
  });

  test("the session id stays explicit - it belongs to the session, not the message", () => {
    assert.match(ACTIONS, /\.\.\.m, sessionId: s\.id,/);
  });

  test("it really is an upsert by id, which is why omitting a field erased it", () => {
    const persist = read("src/frontend/lib/persist.ts");
    const fn = persist.slice(persist.indexOf("export async function persistChatbotMessageStrict"));
    assert.match(fn.slice(0, 1200), /sbUpsertStrict\("chatbot_messages", \[\{[\s\S]*?\}\], "id"\)/);
    assert.match(fn.slice(0, 1200), /request_app_key: msg\.requestId \?\? null,/);
    assert.match(fn.slice(0, 1200), /sources: msg\.sources && msg\.sources\.length > 0/);
  });
});
