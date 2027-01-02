/* THE CONVERSATIONAL TURNS OF THE HOME CHATBOT, ANSWERED BY THE MODEL.
 *
 * PM 2026-12-30: "Route every question in the chatbot to the model", after
 * two reports in one sitting:
 *
 *   - "OK", typed in reply to Ally's own "please re-type your question",
 *     came back as "Sorry, I could not understand what you typed." "ok"
 *     and "okay" sat in the garbage gate's placeholder list beside "asdf".
 *   - "thanks. I am interested in something else." came back as "I don't
 *     have a reliable, current answer for that in Anand" - the empty-search
 *     refusal, which returns without calling any model.
 *
 * Both were fixed strings. Reading "ok" correctly needs the turn before
 * it, and a fixed string has no turn before it.
 *
 * THE THREE INPUTS (PM 2026-12-30, the same three every chatbot model call
 * gets): the person's profile, the whole session's conversation, and the
 * search results. A conversational turn usually has no results, and none
 * means the reply states no facts at all - which is the constitution's
 * first rule, not a special case for this file.
 *
 * Returns null when there is no key, the call fails, or the reply comes
 * back unusable. The caller's fixed string then answers, so a model that
 * is down costs the tone of one reply and never the reply itself.
 */

import { composeSystemPrompt, CHATBOT_SMALLTALK_PROMPT } from "./prompts/compose.ts";
import { plainDash } from "./format.ts";

/* THE SAME MODEL THE CITY ANSWER USES, chosen the same way.
 *
 * PM 2026-12-30: "hey" came back with the code-written fallback twice in
 * a row, word for word. This was hardcoded to mistral-large-latest while
 * every working call in the app reads MISTRAL_MODEL and falls back to
 * mistral-small-latest - so if the key or the deployment does not serve
 * large, every request here 400'd and took the fallback, silently and
 * every time. A second model name is a second thing to keep in step, and
 * it was out of step the day it was written. */
const MODEL = process.env.MISTRAL_MODEL?.trim() || "mistral-small-latest";
/* Shorter than the city answer's: there is nothing to look up, so a slow
   reply here is worse than a plain one. */
const TIMEOUT_MS = 9_000;

type FetchFn = typeof fetch;
let fetcherForTests: FetchFn | null = null;
/** Tests only: stand in for the network. */
export function setSmallTalkFetcherForTests(f: FetchFn | null): void { fetcherForTests = f; }

export interface SmallTalkInput {
  /** What they just typed. */
  message: string;
  cityName: string;
  /** Their first name, when Ally has it - used at most once per session. */
  firstName?: string;
  /** Input 1: the profile block, exactly as the city answer gets it. */
  profileCtx?: string;
  /** Input 2: every earlier turn of THIS session, oldest first. */
  history?: Array<{ role: "user" | "ally"; text: string }>;
  /** Input 3: whatever the search found. Usually nothing, here. */
  found?: ReadonlyArray<{ title: string; url: string; snippet: string }>;
  /** True when Ally has already spoken in this session, so the model does
   *  not open with their name a second time. */
  greetedAlready?: boolean;
}

/** One conversational reply, or null to let the caller's fixed string answer. */
export async function smallTalkReply(input: SmallTalkInput): Promise<string | null> {
  const apiKey = process.env.MISTRAL_API_KEY?.trim() || "";
  if (!apiKey) return null;
  const doFetch = fetcherForTests ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const found = input.found ?? [];
    const res = await doFetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        /* Not 0: the city answer is pinned to 0 because a fact must not
           vary, and nothing here is a fact. A reply that is word-identical
           every time a person says "ok" is the failure this call exists to
           fix. Low enough that it cannot wander. */
        temperature: 0.4,
        max_tokens: 160,
        messages: [
          { role: "system", content: composeSystemPrompt(CHATBOT_SMALLTALK_PROMPT) },
          /* INPUT 2: the session, as real turns. The whole of it, capped
             at the last 10 exchanges like the city answer (PRD 12.7) - the
             turn before this one is the one that carries the meaning, and
             it is always inside that window. */
          ...(input.history ?? []).slice(-10).map((m) => ({
            role: m.role === "ally" ? "assistant" : "user",
            content: m.text.slice(0, 600),
          })),
          {
            role: "user",
            content:
              /* INPUT 1 */
              (input.profileCtx
                ? `ASKER PROFILE (read this before replying):\n${input.profileCtx}\n\n` : "") +
              `City they are settling into: ${input.cityName}\n` +
              (input.firstName ? `Their first name: ${input.firstName}\n` : "") +
              `You have ${input.greetedAlready ? "already spoken" : "not yet spoken"} in this conversation.\n` +
              `Their latest message: ${input.message}\n\n` +
              /* INPUT 3 - stated either way, so the model is never left to
                 assume it has sources it was not given. */
              (found.length === 0
                ? "SEARCH RESULTS: none were found for this message, so you have NO "
                  + "facts and must state none. Acknowledge what they said and ask "
                  + "what they are looking for."
                : `SEARCH RESULTS (${found.length}) - the only facts you have:\n`
                  + found.slice(0, 6).map((r, i) =>
                      `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join("\n\n")) +
              "\n\nReply in one or two short sentences. Plain text only.",
          },
        ],
      }),
      signal: controller.signal,
    } as Parameters<FetchFn>[1]);
    if (!res.ok) {
      /* LOUD, like the city answer's. This returned null in silence, so a
         call that failed on every single request looked exactly like a
         model that had nothing to say (PM 2026-12-30). */
      console.warn(`chatbot smalltalk: ${res.status} - the fixed reply answers instead`);
      return null;
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content;
    const text = cleanReply(typeof raw === "string" ? raw : "");
    /* A SALUTATION MUST NAME THE PERSON, OR NOBODY.
       PM 2026-12-29: asked to open with a name, the model addressed her as
       "Anand" - the city - and then as "Aashi", invented. The prompt now
       names the one field a name may come from; this is the check behind
       it, because a prompt rule alone has been enough exactly never. A
       greeting addressed to the wrong name is worse than one addressed to
       no name, so the reply is refused and the code-written greeting (which
       composes the name itself) answers instead. */
    return text !== null && callsThemTheWrongName(text, input.firstName) ? null : text;
  } catch (e) {
    console.warn("chatbot smalltalk: call failed -",
      e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** True when the reply OPENS by addressing someone who is not this person.
 *
 *  Only a salutation counts - "Hey Meha", "Hi Aashi" - because that is the
 *  shape the bug took and the only place a stray capitalised word is being
 *  used AS a name. A name appearing later in a sentence is not a
 *  salutation and is left alone. With no first name to compare against,
 *  any salutation at all is wrong: Ally would be inventing one. */
export function callsThemTheWrongName(reply: string, firstName?: string): boolean {
  const m = /^(?:hi|hey|hello|hiya|namaste|good (?:morning|afternoon|evening))[,!]?\s+(\p{L}[\p{L}'’-]*)/iu
    .exec(reply.trim());
  if (!m) return false;
  const said = m[1];
  /* Capitalised, or it is not being used as a name: "Hey there", "Hi
     again", "Hello you" are all salutations to nobody in particular and
     are perfectly fine. The `i` flag is on the opener because the model
     capitalises its first word; the NAME's own capital is checked here. */
  if (!/^\p{Lu}/u.test(said)) return false;
  /* Words that follow a greeting and are not names, capitalised or not. */
  if (["There", "Again", "You", "Everyone", "Friend"].includes(said)) return false;
  const mine = (firstName ?? "").trim();
  if (!mine) return true;
  return said.toLowerCase() !== mine.toLowerCase();
}

/** What comes back, or null when it is not usable.
 *
 *  The model is asked for plain text and mostly gives it; this strips the
 *  wrappers it reaches for anyway (a quoted line, a "Ally:" label, a JSON
 *  object) rather than putting them in front of a person. An empty or
 *  implausibly long reply is refused outright - the caller's fixed string
 *  is better than a wall of text where one sentence was asked for. */
export function cleanReply(raw: string): string | null {
  let t = raw.trim();
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      const o = JSON.parse(t) as Record<string, unknown>;
      const v = o?.reply ?? o?.text ?? o?.answer;
      t = typeof v === "string" ? v.trim() : "";
    } catch { return null; }
  }
  t = t.replace(/^(?:ally|assistant)\s*:\s*/i, "").trim();
  /* A reply the model wrapped in quotes, opened AND closed - not a reply
     that happens to quote something at its end. */
  if (/^["'“‘]/.test(t) && /["'”’]$/.test(t)) t = t.slice(1, -1).trim();
  t = t.replace(/\s+/g, " ").trim();
  /* PM 2027-01-02: voice rule enforced in code too - no em/en dash reaches
     the screen from a chatbot reply. */
  t = plainDash(t);
  if (t.length === 0 || t.length > 400) return null;
  return t;
}
