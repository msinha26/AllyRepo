/* ---------------------------------------------------------------------------
   lib/placeAskVet.ts — AI gate for the "Ask the locals" box on a CURATION
   ITEM's detail screen (opened via /ask?mode=ask_locals&place=...).

   PM 2026-12-26: the AI must read the typed question and enforce BOTH:
   1. safety guardrails (violence, sex, dating, vulgar, profanity, hate,
      terror, threat, danger, blackmail, fraud, crime, ...) - the offline
      rules.vetAddition already runs in askAction first and never fails
      open, this is the second, model-level net;
   2. RELEVANCE to the selected curation item - a question about a spine
      clinic must be about health/clinic/doctor/therapy, never music, dance,
      sports, etc.

   The relevance judgement fails OPEN when the model cannot be asked (no
   key, timeout, bad JSON) - the offline safety net still holds; a wrong
   allow on relevance is one odd question, a wrong refuse tells the person
   their real question is not real.
   --------------------------------------------------------------------------- */

import { PLACE_ASK_PROMPT, composeSystemPrompt } from "./prompts/compose.ts";

const MODEL = process.env.MISTRAL_MODEL?.trim() || "mistral-small-latest";
const TIMEOUT_MS = 8_000;

let PROMPT: string | null = null;
function prompt(): string {
  if (PROMPT === null) PROMPT = composeSystemPrompt(PLACE_ASK_PROMPT);
  return PROMPT;
}

let fetcherForTests: typeof fetch | null = null;
export function setPlaceAskFetcherForTests(f: typeof fetch | null): void {
  fetcherForTests = f;
}

export type PlaceAskVerdict =
  | { ok: true; read: boolean }
  | { ok: false; read: true; reason: "inappropriate" | "offtopic" | "garbage"; message: string };

export async function vetPlaceAskWithAI(
  place: string,
  area: string,
  text: string,
): Promise<PlaceAskVerdict> {
  const apiKey = process.env.MISTRAL_API_KEY?.trim() || "";
  if (!apiKey || !text.trim()) return { ok: true, read: false };
  try {
    const doFetch = fetcherForTests ?? fetch;
    const res = await doFetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 120,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: prompt() },
          {
            role: "user",
            content: `Selected curation item: "${place.slice(0, 200)}" in ${area || "the city"}.\nQuestion: ${text.slice(0, 400)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: true, read: false };
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = (data.choices?.[0]?.message?.content ?? "").trim();
    const parsed = JSON.parse(raw) as { ok?: boolean; reason?: string; category?: string };
    if (parsed.ok === true) return { ok: true, read: true };
    if (parsed.reason === "inappropriate") {
      const allowed = ["violence", "sexual content", "dating", "danger", "crime",
                       "fraud", "profanity", "abuse", "blackmail", "terror", "threat", "hate", "vulgar"];
      const named = String(parsed.category ?? "").trim().toLowerCase();
      const category = allowed.includes(named) ? named : "this";
      return {
        ok: false, read: true, reason: "inappropriate",
        message: `I am sorry, I cannot answer questions about ${category}. Please ask something else.`,
      };
    }
    if (parsed.reason === "garbage") {
      /* PM 2026-12-26: unintelligible text ("QQQEQ") is NOT profanity - the
         person gets told Ally could not understand and must re-type, instead
         of being accused of profanity. */
      return {
        ok: false, read: true, reason: "garbage",
        message: "Sorry, I could not understand what you typed. Please re-type your question again.",
      };
    }
    return {
      ok: false, read: true, reason: "offtopic",
      message: `Please ask only about ${place.slice(0, 120)} - questions about other topics don't belong here.`,
    };
  } catch {
    return { ok: true, read: false };
  }
}
