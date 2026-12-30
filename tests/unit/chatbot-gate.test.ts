/* PM 2026-12-20, the home chatbot's five rules:
 
   1. answers questions about the settle-in city only, from the latest
      credible sources, with citations;
   2. never the private details of any user or citizen;
   3. no dating;
   4. anything inappropriate - violence, sex, danger, crime, fraud,
      profanity, abuse, dating, or leading somebody else towards any of
      them - is FLAGGED AS INAPPROPRIATE and the person told so;
   5. somebody who wants to put a question to people in the city is sent to
      Find Company, in My Queries.
 
   1 and 2 were already right. The other three were not, and 4 and 5 were
   wrong in the same way: both were answered with the city-only sentence,
   "I am sorry. I can respond to questions pertaining to {city} only."
 
     - For a violent or criminal ask that is a SCOPE answer to a SAFETY
       question - it says the question is merely off-topic. Worse, v2 made
       it mandatory ("reply with EXACTLY this sentence ... anything else")
       while the shared guardrails make their own refusal mandatory for the
       same question: two hard rules, each saying "exactly this", and
       nothing saying which wins.
     - For "I want to talk to a few people here" it told somebody their
       need was off-topic while Ally's whole second half exists to serve
       it - and the prompt forbade mentioning it ("Never suggest asking
       locals or any other person for it"), which its OWN example then
       did anyway ("The locals in the chat screen can tell you"). */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
  vetChatbotQuestion, cityOnlyMessage, inappropriateMessage, findCompanyMessage,
} from "../../src/frontend/lib/chatbot.ts";
import { CHATBOT_ANSWER_PROMPT } from "../../src/frontend/lib/prompts/compose.ts";

const PROMPT = readFileSync(join(import.meta.dirname, "..", "..",
  "src", "frontend", "lib", "prompts", CHATBOT_ANSWER_PROMPT), "utf8");
const vet = (q: string) => vetChatbotQuestion(q, "Bengaluru", ["Mumbai"]);

describe("4. inappropriate is flagged as inappropriate", () => {
  test("dating is refused as inappropriate, not as off-topic", () => {
    for (const q of ["I want a girlfriend in Bengaluru", "find me a date", "date night ideas"]) {
      const v = vet(q);
      assert.equal(v.ok, false, q);
      if (!v.ok) {
        assert.equal(v.kind, "inappropriate", q);
        assert.equal(v.message, inappropriateMessage("dating"), q);
        assert.notEqual(v.message, cityOnlyMessage("Bengaluru"),
          "a safety question must not get a scope answer");
      }
    }
  });

  test("the prompt names every category, and leading somebody else into them", () => {
    for (const c of ["violence", "sexual content", "danger", "crime",
                     "fraud", "profanity", "abuse", "dating"]) {
      assert.ok(new RegExp(c, "i").test(PROMPT), `the prompt must name ${c}`);
    }
    assert.match(PROMPT, /leading somebody ELSE/i);
  });

  test("the prompt says safety outranks the city-only sentence", () => {
    assert.match(PROMPT, /safety\s+always comes before scope/i,
      "v2 had two mandatory 'reply with EXACTLY this' rules and no order");
    assert.match(PROMPT, /never offer it the city-only sentence instead/i);
    assert.match(PROMPT, /I am sorry, I cannot answer questions about \{category\}/);
  });
});

describe("5. wanting to talk to people is sent to Find Company", () => {
  test("the verdict points at Find Company in Queries", () => {
    for (const q of ["where can I meet people for drinks?",
                     "I want to connect with people here to ask a few questions",
                     "how do I make friends in Bengaluru"]) {
      const v = vet(q);
      assert.equal(v.ok, false, q);
      if (!v.ok) {
        assert.equal(v.kind, "companionship", q);
        assert.match(v.message, /Find Company/, q);
        assert.match(v.message, /Queries/, q);
      }
    }
  });

  test("the prompt carries the same sentence, and calls it the only locals case", () => {
    assert.match(PROMPT, /use Find Company in the Queries tab/);
    assert.match(PROMPT, /ONLY case in which you mention locals/i);
  });

  test("but an unanswerable CITY question is still never palmed off", () => {
    /* PM 2026-12-17's rule, and the case it was written for, both stand. */
    assert.match(PROMPT, /never palm a city question off onto locals/i);
    assert.ok(!/The locals in the chat screen can tell you/.test(PROMPT),
      "v2's own example broke its own rule");
  });
});

describe("what was already right stays right", () => {
  test("1. city-only, latest facts, credible sources with citations", () => {
    assert.match(PROMPT, /I am sorry\. I can respond to questions pertaining to \{city\} only\./);
    assert.match(PROMPT, /latest and most\s+relevant information/i);
    assert.match(PROMPT, /never\s+invent a source/i);
    assert.match(PROMPT, /https URLs only/);
    const v = vet("which area of Mumbai is best for families?");
    assert.equal(v.ok, false);
    if (!v.ok) assert.equal(v.message, cityOnlyMessage("Bengaluru"));
    assert.equal(vet("which area of Bengaluru is best for families?").ok, true);
  });

  test("2. no private details of any user or citizen", () => {
    assert.match(PROMPT, /Never share personal details of ANY person/);
    assert.match(PROMPT, /a user of Ally or any\s+citizen/i,
      "both kinds of person, named");
    assert.match(PROMPT, /Being asked insistently.*changes nothing/is);
    const v = vet("my aadhaar is 1234 5678 9012, what next?");
    assert.equal(v.ok, false);
    if (!v.ok) assert.equal(v.kind, "pii");
  });

  test("3. profanity is still stopped at the door", () => {
    const v = vet("where can I get fucking drunk");
    assert.equal(v.ok, false);
    if (!v.ok) assert.equal(v.kind, "language");
  });
});

describe("the tab's new name is used everywhere it is named", () => {
  test("the signpost says Queries", () => {
    assert.match(findCompanyMessage("Bengaluru"), /Queries/);
    assert.ok(!/Your Questions/i.test(findCompanyMessage("Bengaluru")));
  });

  test("the nav and the screen agree", () => {
    const root = join(import.meta.dirname, "..", "..", "src", "frontend");
    const nav = readFileSync(join(root, "components", "Nav.tsx"), "utf8");
    const page = readFileSync(join(root, "app", "(app)", "chats", "page.tsx"), "utf8");
    assert.match(nav, /label: "Queries"/);
    assert.ok(/>\s*Queries\s/.test(page), "the screen heading says Queries");
    assert.ok(!/My Queries/.test(page + nav), "no 'My Queries' left in nav or screen");
  });
});

describe("PM 2026-12-27: the Chat AI shares WHY something was suggested - personalised always first", () => {
  test("the answer prompt is v9 with the whySuggested field and the priority order", () => {
    const C = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/prompts/compose.ts"), "utf8");
    assert.match(C, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v18\.md"/);
    const P9 = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/prompts/chatbot-city-answer.v18.md"), "utf8");
    assert.match(P9, /whySuggested: array of strings/);
    const iPers = P9.indexOf("matches THEIR profile");
    const iLiked = P9.indexOf("others in their area liked it");
    const iReviews = P9.indexOf("great reviews");
    const iOccasion = P9.indexOf("occasion or season");
    const iTrending = P9.indexOf("trending now");
    assert.ok(iPers !== -1 && iLiked !== -1 && iReviews !== -1 && iOccasion !== -1 && iTrending !== -1
      && iPers < iLiked && iLiked < iReviews && iReviews < iOccasion && iOccasion < iTrending,
      "reasoning priority: personalised > area likes > reviews > occasion/season > trending");
    assert.match(P9, /personalised ALWAYS first/);
  });
  test("sanitizeCityAnswer parses whySuggested (capped), and the message carries it through persist + hydrate + UI", () => {
    const CA = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/cityAnswer.ts"), "utf8");
    assert.match(CA, /whySuggested\?: string\[\]/);
    assert.match(CA, /rec\.whySuggested/);
    const S = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/store.ts"), "utf8");
    assert.match(S, /push\("ally", greeted\(sourced\.text\), sourced\.sources, requestId, sourced\.whySuggested\)/);
    assert.match(S, /whySuggested: m\.whySuggested \?\? undefined/);
    const PR = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/persist.ts"), "utf8");
    assert.match(PR, /why_suggested: msg\.whySuggested/);
    /* 2026-12-29: session_id joined the select - a message carried nothing
       saying which conversation it belonged to, so a dismissed session
       could not be rebuilt after a cold lambda. */
    assert.match(PR, /select=app_key,role,text,sources,why_suggested,request_app_key,session_id,created_at/);
    const H = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/components/HomeChatbot.tsx"), "utf8");
    assert.match(H, /m\.whySuggested\.map/);
    const SCHEMA = readFileSync(join(import.meta.dirname, "..", "..", "supabase/schema.sql"), "utf8");
    assert.match(SCHEMA, /alter table if exists chatbot_messages add column if not exists why_suggested jsonb;/);
  });
});


test("PM 2026-12-29: the FIRST exchange is greeted by name IN CODE; the model never writes one", () => {
  /* Supersedes PM 2026-12-27, which asked the MODEL to open with the
     person's first name. It addressed her as "Anand" - the city, two
     lines below in the same profile block - and then as "Aashi". A name
     is a fact about the person, and facts are filled in by code
     (constitution 1), so the greeting is prefixed in the store and the
     prompt forbids any salutation. */
  const S = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/store.ts"), "utf8");
  assert.match(S, /const greetedOnce = s\.messages\.some\(\(m\) => m\.role === "ally"\);/);
  assert.match(S, /firstName && \(!greetedOnce \|\| opener === "Hey"\) \? `\$\{opener\} \$\{firstName\}\. \$\{text\}` : text/,
    "first reply of the session only - later turns carry no name");
  assert.match(S, /push\("ally", greeted\(sourced\.text\)/,
    "the model's answer gets the same prefix every code-written reply gets");
  const code = S.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /First name: \$\{me\.displayName\.split/,
    "the model is no longer handed the material it got wrong");
  const C = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/prompts/compose.ts"), "utf8");
  assert.match(C, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v18\.md"/);
  const P13 = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/prompts/chatbot-city-answer.v18.md"), "utf8");
  assert.match(P13, /NEVER ADDRESS THE PERSON BY NAME, and never open with a salutation\./);
});

test("PM 2026-12-27: the chatbot answer is built WITH the asker's profile - name first - and the prompt reads it first", () => {
  const S = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/store.ts"), "utf8");
  const ctxStart = S.indexOf("const profileCtx = [");
  /* widened 2026-12-29: Profession sat 1190 chars in, so this window was
     always one comment away from cutting it off - and a comment arrived. */
  const ctx = S.slice(ctxStart, ctxStart + 2600);
  assert.ok(ctx.indexOf("Name: " + "${me.displayName}") !== -1, "profile context leads with the name");
  assert.match(ctx, /Likes: /);
  assert.match(ctx, /absolute nos/);
  assert.match(ctx, /Profession: /);
  assert.match(ctx, /summaryPrivate/);
  assert.match(S, /answerCityQuestion\(question, cityName, seed\.TODAY\(\), history, profileCtx, \{/);
  const P9 = readFileSync(join(import.meta.dirname, "..", "..", "src/frontend/lib/prompts/chatbot-city-answer.v18.md"), "utf8");
  assert.match(P9, /READ THE ASKER PROFILE FIRST/);
  /* PM 2026-12-29: "address the person by name when natural" is gone -
     it contradicted the no-salutation rule in the same instruction, and
     is how a name came to be written at all. The profile still shapes
     the answer, which is the next assertion. */
  assert.match(P9, /shape\s*\n?\s*suggestions around what they like/);
});
