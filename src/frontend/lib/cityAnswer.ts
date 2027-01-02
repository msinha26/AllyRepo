/* The home-page chatbot's city-answer call.

   PM 2026-12-16: "Response to question 'tell me where to find best
   icecreams' is incorrect. Update the system prompt to fetch the latest
   and most relevant information from credible sources to display to user
   with citations."

   A fact question about the settled-in city now goes to Mistral with the
   CHATBOT_ANSWER_PROMPT (city + TODAY'S DATE in the user message) and a
   strict JSON schema: { answer, sources[] }. The reply is sanitized -
   https URLs only, strings capped, at most 5 sources - and only then used.

   Without a key, on a timeout, a refusal or an off-spec reply, this returns
   null and the caller falls back to the checked-content answer, so the app
   works offline and the tests stay deterministic (setCityAnswerFetcherForTests
   injects the model call in tests). */

import { composeSystemPrompt, CHATBOT_ANSWER_PROMPT } from "./prompts/compose.ts";
import { plainDash } from "./format.ts";
import { asksAboutThePerson } from "./chatbot.ts";
import { resultsBlock, searchForCityQuestion, type WebResult } from "./webSearch.ts";

const MODEL = process.env.MISTRAL_MODEL?.trim() || "mistral-small-latest";
const TIMEOUT_MS = 10_000;
/* PM 2026-12-17: the answer must NOT be truncated - caps are ceilings
   against abuse, not cuts on real answers. */
const CAPS = { answer: 6000, name: 80, url: 300 } as const;

export interface CityAnswer {
  text: string;
  sources: Array<{ name: string; url: string }>;
  /** PM 2026-12-27: why a suggestion was made, when the person asks - the
     personalised reason always first (chatbot-city-answer.v9). */
  whySuggested?: string[];
}

type FetchFn = typeof fetch;
let fetcherForTests: FetchFn | null = null;
export function setCityAnswerFetcherForTests(f: FetchFn | null): void {
  fetcherForTests = f;
}

function cleanStr(v: unknown, cap: number): string | null {
  if (typeof v !== "string") return null;
  const s = plainDash(v.trim());
  if (!s) return null;
  return s.slice(0, cap);
}

/** The sanitizer: https-only URLs from real-looking domains, capped strings,
    at most 5 sources. An answer with no usable source is still allowed when
    it honestly says it cannot answer (empty sources); an answer with text
    but no sources at all is treated as off-spec only when it does not look
    like an honest no - the model's own words decide. */
export function sanitizeCityAnswer(raw: unknown): CityAnswer | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const text = cleanStr(rec.answer, CAPS.answer);
  if (!text) return null;
  const sources: Array<{ name: string; url: string }> = [];
  if (Array.isArray(rec.sources)) {
    for (const s of rec.sources.slice(0, 12)) {
      if (typeof s !== "object" || s === null) continue;
      const sr = s as Record<string, unknown>;
      const name = cleanStr(sr.name, CAPS.name);
      const url = cleanStr(sr.url, CAPS.url);
      /* https only, and a real host: an http or invented link never reaches
         the screen as a citation. */
      if (name && url && /^https:\/\/[^\s/]+\.[^\s/]+/.test(url)) sources.push({ name, url });
    }
  }
  /* PM 2026-12-27: the reasoning lines, capped - personalised first as the
     prompt orders them. */
  const whySuggested: string[] = [];
  if (Array.isArray(rec.whySuggested)) {
    for (const w of rec.whySuggested.slice(0, 5)) {
      const line = cleanStr(w, 140);
      if (line) whySuggested.push(line);
    }
  }
  return { text, sources, ...(whySuggested.length > 0 ? { whySuggested } : {}) };
}

function schema() {
  return {
    name: "city_answer",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["answer", "sources"],
      properties: {
        answer: { type: "string", description: "Courteous plain-text answer, 2-6 sentences, about the named city as of today's date only." },
        sources: {
          type: "array",
          maxItems: 5,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "url"],
            properties: {
              name: { type: "string", description: "Short source name." },
              url: { type: "string", description: "Full https URL of the credible source." },
            },
          },
          description: "Credible sources the answer rests on; empty when honestly unsure.",
        },
      },
    },
  };
}

async function callMistral(
  question: string, cityName: string, today: string, found: readonly WebResult[],
  history?: Array<{ role: "user" | "ally"; text: string }>,
  profileCtx?: string,
): Promise<unknown> {
  const apiKey = process.env.MISTRAL_API_KEY?.trim() || "";
  if (!apiKey) return null;
  const doFetch = fetcherForTests ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await doFetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        max_tokens: 2600,
        messages: [
          { role: "system", content: composeSystemPrompt(CHATBOT_ANSWER_PROMPT) },
          /* The session's earlier exchanges go in as real messages, so a
             follow-up resolves against them (PM 2026-12-23). Capped to the
             last 10 exchanges to keep the call small (PRD 12.7). */
          ...(history ?? []).slice(-10).map((m) => ({
            role: m.role === "ally" ? "assistant" : "user",
            content: m.text.slice(0, 600),
          })),
          {
            role: "user",
            content:
              (profileCtx ? `ASKER PROFILE (read and weigh this BEFORE answering):\n${profileCtx}\n\n` : "") +
              `City: ${cityName}\nToday's date: ${today}\nQuestion: ${question}\n\n` +
              `SEARCH RESULTS (${found.length}) - the only facts you have:\n` +
              `${resultsBlock(found)}\n\n` +
              "Answer about this city only, from these results alone, and cite the " +
              "ones you used by their own url.",
          },
        ],
        response_format: { type: "json_schema", json_schema: schema() },
      }),
      signal: controller.signal,
    } as Parameters<FetchFn>[1]);
    if (!res.ok) throw new Error(`mistral ${res.status}`);
    const data = await res.json();
    const choice = data?.choices?.[0];
    if (choice?.stop_reason === "refusal" || !choice?.message?.content) throw new Error("no content");
    return JSON.parse(choice.message.content);
  } finally {
    clearTimeout(timer);
  }
}

/** Answer one city question from the latest credible information, with
    citations. Null when there is no key or the call fails - the caller's
    fallback then answers. */
/* PM 2026-12-29: "the user asks a follow-up question for the response that
   the chatbot gave just prior. AI is not able to understand it."

   The session history DID reach the model - it goes in as real user and
   assistant turns, and the profile goes in above the question. What it
   never reached was the SEARCH. searchForCityQuestion was handed the raw
   words, so "ok. tell memore" went to the web as a literal query, came
   back with nothing about Anand, and the prompt's own rule - answer from
   these results alone - left the model no honest move except to ask for a
   rephrase. The answer step had the context; the step that decides what
   there is to answer FROM did not.

   A follow-up is resolved against the last real question before it is
   searched. Deterministic, in code, and no second model call: the fixed
   rules do not live in a prompt (constitution 6) and no AI call starts
   another (constitution 9, ADR-0004).

   Conservative by design. It only fires when the question cannot stand on
   its own - too thin to search, or opening with a word that points back at
   something already said. Anything self-contained is searched exactly as
   it was typed. */
const FOLLOW_UP_OPENER =
  /^(ok|okay|and|also|so|but|yes|yeah|no|hmm|right)\b|\b(tell me more|more about|more|what else|anything else|go on|continue|elaborate|explain|why|how so|what about|how about|that one|those|it|them|there)\b/i;

/** Words that carry a topic, so a question can be judged self-contained. */
function contentWords(q: string): string[] {
  const STOP = new Set([
    "a", "an", "the", "is", "are", "was", "were", "do", "does", "did", "can", "could",
    "will", "would", "shall", "should", "may", "might", "i", "me", "my", "you", "your",
    "we", "us", "it", "its", "this", "that", "these", "those", "to", "of", "in", "on",
    "at", "for", "with", "about", "and", "or", "but", "so", "ok", "okay", "please",
    "tell", "more", "else", "what", "which", "who", "how", "why", "when", "where",
  ]);
  return q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** The query to SEARCH for: the question as typed, or - when it leans on
 *  what was just said - the last real question carried forward with it. */
/** PM 2026-12-29: a question that cannot be searched on its own.
 *
 *  "Tell me more" came back with podcasts and chess players, because the
 *  words are a real English phrase with no topic in them. Widening the
 *  SEARCH against the last question was the first answer to that, and it
 *  guesses which of two things was meant. The PM's answer is better:
 *  ASK. Exported so the store can decide that before any search runs. */
/** PM 2026-12-29: a message that points back and says NOTHING ELSE.
 *
 *  "Tell me more" is two readings at once - more about the city, or more
 *  about that answer - and guessing between them is what produced an
 *  answer about podcasts. "and tomorrow?" after a weather answer is NOT
 *  that: "tomorrow" is a topic word, the referent is plain, and asking
 *  "did you mean...?" would be obtuse. One content word is the whole
 *  difference, and it is the line between clarifying and answering. */
export function hasNoTopicOfItsOwn(question: string): boolean {
  return contentWords(question.trim()).length === 0;
}

/* "GIVE ME THE NAMES" - OF WHAT?
 *
 * PM 2026-12-30, the end of a four-turn exchange:
 *   "give me the list of such places" -> the previous answer, repeated
 *   "give me the names"              -> "I don't have a reliable answer"
 *
 * Measured: "give me the names" was sent to Brave as literally "give me
 * the names Anand", which can return nothing useful. doesNotStandAlone
 * counts "give" and "names" as two content words, and the two-word case
 * defers to FOLLOW_UP_OPENER - a list of openers ("tell me more", "what
 * else", "go on") that does not include this shape at all.
 *
 * The shape is a BACK-REFERENCE plus nothing of its own: "such places",
 * "the names", "those", "list them". It asks to expand the previous
 * answer, so the previous question is what must be searched.
 *
 * The irony of the reported case: the turn before had cited five pages
 * that are LISTS OF PLACE NAMES. The answer was already in hand.
 */
const POINTS_BACK =
  /\b(such|those|these|them|they|the (?:names?|list|ones)|that list|the above|which ones)\b/i;

/* Nouns that name no subject - they are placeholders for whatever was
   just discussed. "places" in "give me the list of such places" adds
   nothing the previous turn did not already say. */
const SAYS_NOTHING_NEW = new Set([
  "give", "list", "lists", "name", "names", "show", "tell", "share", "send",
  "place", "places", "spot", "spots", "option", "options", "thing", "things",
  "one", "ones", "item", "items", "such", "those", "these", "them", "they",
  "above", "mentioned", "said", "suggest", "suggested", "suggestion", "suggestions",
]);

/** True when the message asks to EXPAND the previous answer and carries no
 *  subject of its own - "give me the names", "list them", "the names of
 *  such places".
 *
 *  Not when it names something real: "what are the names of Amul's
 *  products" points back in form but says exactly what it wants, and a
 *  question that carries its own subject is answered, never queried. */
export function expandsThePrevious(question: string): boolean {
  if (!POINTS_BACK.test(question)) return false;
  return contentWords(question).every((w) => SAYS_NOTHING_NEW.has(w));
}

export function doesNotStandAlone(question: string): boolean {
  const asked = question.trim();
  const own = contentWords(asked);
  /* THE OPENER ONLY MATTERS WHEN THERE IS NOTHING ELSE. "I meant tell me
     more about Anand in terms of the best places for me to explore"
     contains "tell me more", and an opener test applied to the whole
     string called that thin - a question with six topic words in it
     would have been answered with "did you mean...?". The opener decides
     a borderline case; it cannot overrule a question that carries its
     own subject. */
  if (own.length >= 3) return false;
  if (own.length === 2) return FOLLOW_UP_OPENER.test(asked);
  return true;
}

export function resolveFollowUp(
  question: string,
  history?: Array<{ role: "user" | "ally"; text: string }>,
): string {
  const asked = question.trim();
  /* One definition of "can this be searched as it stands", shared with
     the clarifier above - they must never disagree. PM 2026-12-30: a
     message that only asks to expand the previous answer is the same
     case, however many words it uses to do it. */
  if (!doesNotStandAlone(asked) && !expandsThePrevious(asked)) return asked;
  const own = contentWords(asked);
  /* The most recent earlier question that could itself be searched. Never
     the current one, and never Ally's own words - a follow-up is resolved
     against what the PERSON asked, not against the answer they were
     given. */
  const priors = (history ?? [])
    .filter((m) => m.role === "user" && m.text.trim() !== asked)
    .map((m) => m.text.trim())
    .filter((t) => contentWords(t).length >= 2);
  const prior = priors[priors.length - 1];
  if (!prior) return asked;
  /* Both, so the follow-up still steers: "best thing about Anand" plus
     "tell me more" searches the topic, not the filler. */
  return own.length > 0 ? `${prior} ${asked}` : prior;
}

export async function answerCityQuestion(
  question: string,
  cityName: string,
  today: string,
  /* PM 2026-12-23: the earlier exchanges of the SAME chat session, oldest
     first, so a follow-up ("who is the caption?") is answered with the
     context of what was just discussed ("who will win?"). Never the
     current question - that is the `question` argument. */
  history?: Array<{ role: "user" | "ally"; text: string }>,
  /* PM 2026-12-24: context #1 - the asker's own profile (name, likes,
     dislikes, food, areas, profession, summary). The model must read it
     before answering (prompt v8, instruction 0). */
  profileCtx?: string,
  /* PM 2026-12-27: the asker's likes/absolute-nos, so the Brave results
     themselves are chosen for this person, not just the answer written
     from them. */
  prefs?: { likes?: string[]; absoluteNos?: string[] },
): Promise<CityAnswer | null> {
  try {
    /* FETCH FIRST. PM 2026-12-20, on "who is the minister in Sikka?"
       answered with "I don't have a reliable answer": "AI must fetch
       latest credible information about public places and personalities
       and events or anything public about the settle-in city."

       This used to be a bare chat completion. The prompt asked for the
       latest facts WITH citations and forbade inventing a source, while
       the call gave the model no way to obtain either - so anything
       outside its training became an honest "I don't know", which is what
       the prompt's own instruction 4 tells it to say. The search is the
       half that was missing.

       No results is a real answer, and the caller says it does not know.
       Falling back to the model's memory here would be an uncited claim,
       which is the one thing the grounding rule forbids (constitution 1). */
    /* Resolved against the session before it is searched - see
       resolveFollowUp. The ANSWER still gets the question as it was
       typed; only the query is widened. */
    const found = await searchForCityQuestion(resolveFollowUp(question, history), cityName, prefs);
    /* PM 2026-12-30: "what do you know about me?" came back as "I don't
       have a reliable, current answer for that in Anand". A WEB SEARCH
       cannot answer a question about the person, and returning null here
       means the model is never called - so the ASKER PROFILE, which is in
       this same call and is the only possible source, was never
       consulted. An empty search is not a refusal for these; it is the
       wrong source. The prompt (Instruction 7) answers them from the
       profile, and says so when the profile does not say. */
    if (found.length === 0 && !asksAboutThePerson(question)) {
      console.warn("city answer: nothing found to answer from - saying so, not guessing");
      return null;
    }
    const sanitized = sanitizeCityAnswer(await callMistral(question, cityName, today, found, history, profileCtx));
    if (sanitized) {
      /* A citation may only be one of the pages actually fetched. */
      const allowed = new Set(found.map((r) => r.url));
      sanitized.sources = sanitized.sources.filter((src) => allowed.has(src.url));
    }
    return sanitized;
  } catch (e) {
    console.warn(
      `city answer: failed, checked-content fallback answers - ${
        e instanceof Error ? `${e.name}: ${e.message}` : String(e)
      }`,
    );
    return null;
  }
}
