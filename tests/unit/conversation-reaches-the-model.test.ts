/* PM 2026-12-30: "Route every question in the chatbot to the model ... the
   model needs to get the user context, the user profile ... the context of
   the entire conversation ... the Brave API search results ... The model
   will not make up any data."

   And, in the same sitting: "Keep the floor. Keep all the validations
   existing. Do not remove any validation ... Just in case the model leaks,
   we should be having those security measures, guardrails, voice,
   everything coded."

   The two reports that started it, both answered by fixed strings with no
   model call at all:

     "OK" (typed in reply to Ally's own "please re-type your question")
       -> "Sorry, I could not understand what you typed." "ok" and "okay"
          sat in the garbage gate's placeholder list, beside "asdf".
     "thanks. I am interested in something else."
       -> "I don't have a reliable, current answer for that in Anand."
          Seven words, so the non-question gate (capped at three) passed
          it; it carries content words, so the follow-up clarifier passed
          it; the search found nothing, and answerCityQuestion returns null
          on an empty search WITHOUT calling any model.

   Run: node --test --experimental-strip-types tests/unit/conversation-reaches-the-model.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { cleanReply } from "../../src/frontend/lib/smallTalk.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const STORE = read("src/frontend/lib/store.ts");
const CALL = read("src/frontend/lib/smallTalk.ts");
const PROMPT = read("src/frontend/lib/prompts/chatbot-smalltalk.v1.md");
const COMPOSE = read("src/frontend/lib/prompts/compose.ts");
const GUARD = read("src/frontend/lib/prompts/_guardrails.md");

describe("the conversational turns reach the model", () => {
  test("greeting, acknowledgement and unreadable input all route there", () => {
    assert.match(STORE, /const CONVERSATIONAL_VERDICTS = new Set\(\["greeting", "unclear", "garbage"\]\)/);
    assert.match(STORE, /if \(CONVERSATIONAL_VERDICTS\.has\(verdict\.kind\)\) \{/);
  });

  test("and so does a question whose sources came back empty", () => {
    assert.match(STORE, /if \(await conversationalFallback\(request\.id\)\) return;/);
    assert.match(STORE, /if \(await conversationalFallback\(\)\) return;/);
  });

  test("the empty-source route runs only AFTER a sourced answer failed", () => {
    const i = STORE.indexOf("if (await sourcedAnswer(request.id)) return;");
    const j = STORE.indexOf("if (await conversationalFallback(request.id)) return;");
    assert.ok(i !== -1 && j !== -1 && i < j, "a question that HAS an answer is never diverted");
  });
});

describe("the three inputs, on every call", () => {
  test("they are built before the branch, so every path gets the same three", () => {
    const branch = STORE.indexOf("const verdict = vetChatbotQuestion(question, cityName, others);");
    assert.ok(STORE.indexOf("const profileCtx = [") < branch, "the profile is ready first");
    assert.ok(STORE.indexOf("const history = s.messages") < branch, "and so is the conversation");
  });

  test("1 - the profile goes in, named", () => {
    assert.match(CALL, /ASKER PROFILE \(read this before replying\)/);
    assert.match(STORE, /profileCtx,\n\s*history,/);
  });

  test("2 - the session goes in as real turns, like the city answer", () => {
    assert.match(CALL, /\.\.\.\(input\.history \?\? \[\]\)\.slice\(-10\)\.map\(\(m\) => \(\{/);
    assert.match(CALL, /role: m\.role === "ally" \? "assistant" : "user"/);
  });

  test("3 - the search results, and the ABSENCE of them is stated outright", () => {
    assert.match(CALL, /SEARCH RESULTS: none were found for this message, so you have NO /);
    assert.match(CALL, /facts and must state none/);
    assert.match(CALL, /SEARCH RESULTS \(\$\{found\.length\}\) - the only facts you have/);
  });
});

describe("the floor is intact - every validation still runs", () => {
  test("moderation and distress never reach the model's judgement", () => {
    assert.ok(!/CONVERSATIONAL_VERDICTS = new Set\(\[[^\]]*"inappropriate"/.test(STORE));
    assert.ok(!/CONVERSATIONAL_VERDICTS = new Set\(\[[^\]]*"pii"/.test(STORE));
  });

  test("nor do the gates that say what Ally is for", () => {
    for (const kind of ["city", "companionship", "language"]) {
      assert.ok(!new RegExp(`CONVERSATIONAL_VERDICTS = new Set\\(\\[[^\\]]*"${kind}"`).test(STORE),
        `${kind} keeps its code-written reply`);
    }
  });

  test("the vet still runs first, and the privacy guard still runs before any call", () => {
    const vet = STORE.indexOf("const verdict = vetChatbotQuestion(question, cityName, others);");
    const privacy = STORE.indexOf("const privacy = checkPatterns(question);");
    const call = STORE.indexOf("const spoken = await smallTalkReply({");
    assert.ok(vet !== -1 && privacy !== -1 && call !== -1);
    assert.ok(vet < call, "nothing reaches the model before it has been vetted");
  });

  test("the model's own reply is checked for leaks, on both new paths", () => {
    assert.match(STORE, /if \(spoken && !leaksSystem\(spoken, "", ""\)\) \{/);
    assert.match(STORE, /if \(!spoken \|\| leaksSystem\(spoken, "", ""\)\) return false;/);
  });

  test("and the code-written sentence is still there, as the fallback", () => {
    assert.match(STORE, /push\("ally", greeted\(verdict\.message, verdict\.kind === "greeting" \? "Hey" : "Hi"\)\);/);
    assert.match(STORE, /push\("ally", greeted\(chatbotFallback\)\);/);
  });

  test("a model that is down costs the tone of a reply, never the reply", () => {
    assert.match(CALL, /if \(!apiKey\) return null;/);
    /* It logs now before returning null: a call that failed on every
       single request looked exactly like a model with nothing to say
       (PM 2026-12-30). */
    assert.match(CALL, /\} catch \(e\) \{\n\s*console\.warn\("chatbot smalltalk: call failed -",/);
    assert.match(STORE, /\}\)\.catch\(\(\) => null\);/);
  });

  test("the guardrails and the voice are composed in, as into every prompt", () => {
    assert.match(PROMPT, /\{\{_guardrails\.md\}\}/);
    assert.match(PROMPT, /\{\{_voice\.md\}\}/);
    assert.match(COMPOSE, /export const CHATBOT_SMALLTALK_PROMPT = "chatbot-smalltalk\.v1\.md";/);
    assert.match(GUARD, /\*\*Never explain the system\.\*\*/, "the block it pulls in still says it");
  });
});

describe("it cannot make anything up", () => {
  test("no fact without a source in this call, and memory is not a source", () => {
    assert.match(PROMPT, /NO FACT WITHOUT A SOURCE IN THIS CALL/);
    assert.match(PROMPT, /Your own memory is never a\s*\n?\s*source/);
  });

  test("a fact about the PERSON is a fact like any other", () => {
    assert.match(PROMPT, /it may come from the\s*\n?\s*profile above and from nowhere else/);
    assert.match(PROMPT, /Never infer a preference from what\s*\n?\s*you suggested a moment ago/);
  });

  test("and it never suggests a dislike", () => {
    assert.match(PROMPT, /Never recommend anything the profile lists as a dislike or an absolute/);
  });
});

describe("it reads the turn before, which is the whole point", () => {
  test("the reported case is a worked example, with the wrong answer named", () => {
    assert.match(PROMPT, /they are AGREEING/);
    assert.match(PROMPT, /Not: "Sorry, I could not understand what you typed\."/);
  });

  test("so is the subject change with no subject named", () => {
    assert.match(PROMPT, /thanks\. I am interested in something else/);
    assert.match(PROMPT, /Not: "I don't have a reliable, current answer for that in Anand\."/);
  });

  test("and repeating itself is named as the failure to avoid", () => {
    assert.match(PROMPT, /DO NOT REPEAT YOURSELF/);
    assert.match(PROMPT, /Two identical replies in a row/);
  });

  test("it asks rather than guessing a topic", () => {
    assert.match(PROMPT, /WHEN YOU DO NOT KNOW WHAT THEY WANT, ASK/);
    assert.match(PROMPT, /Do not guess a topic for them/);
  });
});

describe("what comes back is fit to show", () => {
  test("plain text passes through", () => {
    assert.equal(cleanReply("Sure - go ahead. What would you like to know?"),
      "Sure - go ahead. What would you like to know?");
  });

  test("a label or a wrapping quote is stripped, not shown", () => {
    assert.equal(cleanReply('Ally: Of course. What would you like to look at instead?'),
      "Of course. What would you like to look at instead?");
    assert.equal(cleanReply('"No problem. I am here whenever something comes up."'),
      "No problem. I am here whenever something comes up.");
  });

  test("a quote INSIDE a reply is left alone", () => {
    assert.equal(cleanReply('You said "something else" - what did you have in mind?'),
      'You said "something else" - what did you have in mind?');
  });

  test("JSON is unwrapped when it has the reply in it", () => {
    assert.equal(cleanReply('{"reply":"Take your time. What is on your mind?"}'),
      "Take your time. What is on your mind?");
  });

  test("and refused when it is not usable", () => {
    assert.equal(cleanReply(""), null);
    assert.equal(cleanReply("   "), null);
    assert.equal(cleanReply("{not json"), null);
    assert.equal(cleanReply("x".repeat(401)), null, "one sentence was asked for");
  });

  test("it is asked for one or two sentences, and capped", () => {
    assert.match(CALL, /max_tokens: 160/);
    assert.match(PROMPT, /One or two sentences\. Never a list, never a heading/);
  });

  test("not pinned to temperature 0 - nothing here is a fact", () => {
    assert.match(CALL, /temperature: 0\.4/);
    assert.match(CALL, /word-identical\s*\n?\s*(?:\*\s*)?every time a person says "ok" is the failure/);
  });
});

/* PM 2026-12-30, three more reports in the same sitting. */

import { asksForMoreWithoutSaying } from "../../src/frontend/lib/chatbot.ts";
import { callsThemTheWrongName } from "../../src/frontend/lib/smallTalk.ts";

describe("a greeting carries their name, every time", () => {
  test("the 'Hey' opener is exempt from the once-a-session rule", () => {
    /* "hey" came back a bare "How can I help you settle into Anand?" -
       Ally had already spoken, so the name prefix was suppressed. */
    assert.match(STORE, /firstName && \(!greetedOnce \|\| opener === "Hey"\)/);
  });

  test("and the model is told to do it too, from the one field that holds it", () => {
    assert.match(PROMPT, /GREET THEM BY NAME/);
    assert.match(PROMPT, /USE THE EXACT STRING GIVEN TO YOU AS "Their first name"/);
  });

  test("a salutation to the wrong name is refused, not shown", () => {
    assert.ok(callsThemTheWrongName("Hi Anand. How can I help?", "Meha"), "the CITY, the 2026-12-29 bug");
    assert.ok(callsThemTheWrongName("Hey Aashi.", "Meha"), "and the invented one");
    assert.ok(callsThemTheWrongName("Hey Meha.", ""), "with no name known, any salutation is invented");
  });

  test("but a salutation to nobody in particular is fine", () => {
    assert.ok(!callsThemTheWrongName("Hey Meha. How can I help?", "Meha"));
    assert.ok(!callsThemTheWrongName("Hey there, what is up?", "Meha"));
    assert.ok(!callsThemTheWrongName("Sure - go ahead.", "Meha"));
    assert.ok(!callsThemTheWrongName("You could ask Meha later", "Meha"), "not a salutation");
  });

  test("the guard runs on the model's reply before it is pushed", () => {
    assert.match(CALL, /callsThemTheWrongName\(text, input\.firstName\) \? null : text/);
  });
});

describe("an 'ok' is read for what it is agreeing TO", () => {
  test("accepting a boundary is not an invitation to press them", () => {
    assert.match(PROMPT, /You had DECLINED something, or set a boundary/);
    assert.match(PROMPT, /Do NOT press them\s*\n?\s*for a question/);
  });

  test("and a bare ok is often simply the end of the conversation", () => {
    assert.match(PROMPT, /A BARE "ok" OR "fine" IS OFTEN THE END OF THE CONVERSATION/);
    assert.match(PROMPT, /It is completely fine for your reply to close warmly\s*\n?\s*and ask nothing at all/);
    assert.match(PROMPT, /Do not manufacture a question to keep them\s*\n?\s*talking/);
  });

  test("the reported exchange is a worked example with the wrong reply named", () => {
    assert.match(PROMPT, /I am sorry, I cannot answer questions\s*\n?\s*about danger/);
    assert.match(PROMPT, /Thanks for understanding\./);
    assert.match(PROMPT, /Not: "So what would you like to know\?" — too eager/);
  });
});

describe("'anything else' is two questions, so Ally asks which", () => {
  test("asking for more without saying more of what is detected", () => {
    for (const q of ["Anythng else you can suggest?", "anything else?",
                     "what else can you suggest", "any other suggestions?", "any suggestions"]) {
      assert.ok(asksForMoreWithoutSaying(q), `${JSON.stringify(q)} names no subject`);
    }
  });

  test("a typo does not defeat it - the reported message was 'Anythng'", () => {
    assert.ok(asksForMoreWithoutSaying("Anythng else you can suggest?"));
  });

  test("but a question that DOES name its subject is answered, not queried", () => {
    for (const q of ["Anything else for food?", "anything else about housing",
                     "any good cafes nearby?"]) {
      assert.ok(!asksForMoreWithoutSaying(q), `${JSON.stringify(q)} says which way`);
    }
  });

  test("it routes to the model, which has the conversation and can name the topic", () => {
    assert.match(STORE, /if \(lastAnswer && asksForMoreWithoutSaying\(question\)\) \{/);
    assert.match(STORE, /if \(await conversationalFallback\(\)\) return;/);
  });

  test("only when there IS a previous answer to offer back", () => {
    assert.match(STORE, /lastAnswer && asksForMoreWithoutSaying/,
      "a first message of 'any suggestions?' has no topic to name");
  });

  test("and the clarifying question names the running topic, not a generic list", () => {
    assert.match(PROMPT, /NAME THE TOPIC THAT WAS RUNNING/);
    assert.match(PROMPT, /Do you mean more on settling in and meeting people, or something/);
    assert.match(PROMPT, /That answers a question they did not ask/);
  });
});

/* PM 2026-12-30: "hey" came back with the code-written fallback TWICE,
   word for word - and that string is the fixed reply, not a model one.
   The conversational call was hardcoded to mistral-large-latest while
   every other call in the app reads MISTRAL_MODEL, which the deployment
   sets. So it 400'd on every request and took the fallback, silently. */
describe("the conversational call uses the model the app is configured with", () => {
  test("every model call in the app picks it the same way", () => {
    const files = ["cityAnswer", "placeAskVet", "questionSummary", "replyAssess", "smallTalk"];
    for (const f of files) {
      const src = read(`src/frontend/lib/${f}.ts`);
      assert.match(src, /^const MODEL = process\.env\.MISTRAL_MODEL\?\.trim\(\) \|\| "mistral-small-latest";$/m,
        `${f}.ts must not hardcode a model - a second name is a second thing to keep in step`);
    }
  });

  test("and no model name is hardcoded into a request body", () => {
    const src = read("src/frontend/lib/smallTalk.ts").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/mistral-large/.test(src));
    assert.match(src, /model: MODEL,/);
  });

  test("a failed call says so, rather than looking like a model with nothing to say", () => {
    const src = read("src/frontend/lib/smallTalk.ts");
    assert.match(src, /console\.warn\(`chatbot smalltalk: \$\{res\.status\} - the fixed reply answers instead`\)/);
    assert.match(src, /console\.warn\("chatbot smalltalk: call failed -"/);
  });
});
