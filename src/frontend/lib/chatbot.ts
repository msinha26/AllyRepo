/* ---------------------------------------------------------------------------
   lib/chatbot.ts - the home-page chatbot's constitutional guardrails.

   The chatbot answers ONLY questions about the city the person moved to (or is
   planning to move to), known from onboarding. Everything else is refused
   politely, in its own category:

     - objectionable language (sexual, rude, obscene, vulgar, profanity) is
       not tolerated - the person is told upfront;
     - personal ID details (PAN, Aadhaar, voter ID, …) are never accepted;
     - no images or multimedia - the input is text only;
     - questions about any OTHER city are refused;
     - companionship / dating questions (people to meet, drinks, …) are
       refused too: the chat never sends the person to the locals.
   Every refusal for a non-city question is ONE sentence: "I am sorry. I can
   respond to questions pertaining to {city} only."
   --------------------------------------------------------------------------- */

import * as rules from "./rules.ts";

export type ChatbotVerdict =
  | { ok: true }
  | {
      ok: false;
      kind: "language" | "pii" | "city" | "companionship" | "inappropriate" | "garbage"
        /* PM 2026-12-29: a greeting is not a failure - ok is false only
           because no search or model call is needed to answer it. */
        | "greeting" | "unclear";
      message: string;
    };

/* The chatbot's OWN extras, on top of the shared floor in rules.ts.
   PM 2026-12-21: this list used to be the whole of the chatbot's
   moderation, and it held neither "hot chicks" nor anything that would
   catch it - so the question reached the weather branch below and came
   back with a forecast. rules.bannedWordCheck is the floor now (one
   vocabulary, constitution 6); these are the words the floor does not
   carry because they only ever appear in text somebody TYPES, never in
   the profile text the floor also guards. */
const PROFANITY = [
  "sex", "nude", "nudes", "hoe",
];

const PII_TERMS = ["aadhaar", "aadhar", "pan card", "pan number", "voter id", "passport number", "bank account"];
const PII_PATTERNS = [
  /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/,          // Aadhaar-shaped 12 digits
  /\b[A-Z]{5}\d{4}[A-Z]\b/,                  // PAN-shaped
];

/* TWO DIFFERENT THINGS, pulled apart on PM 2026-12-20.
 
   DATING is inappropriate and is refused as such - Ally is not a dating
   app (constitution 8), and "I can only answer questions about {city}"
   is a scope answer to a safety question.
 
   WANTING TO TALK TO PEOPLE HERE is a real need with a real home in the
   product: Find Company, in My Queries. It used to get the same flat
   city-only sentence, which told somebody their need was off-topic while
   Ally's whole second half exists to serve it.
 
   PM 2026-12-17's rule still holds in the case it was written for: an
   unanswerable CITY question is never palmed off with "ask the locals".
   Signposting an explicit request to meet people is not that. */
const DATING = /\b(dating|a date|date night|romantic|girlfriend|boyfriend|boy friend|girl friend|hook ?up|matrimony|marry me)\b/i;
const CONNECT = /\b(meet\s?(new\s?)?people|people to meet|hang\s?out|for drinks?|beer|companion|company|make friends?|friend|buddy|where.*people.*(meet|drinks?)|like-minded|connect with (people|locals|others|someone))\b/i;

/** The notice above the home chat: what may be asked, then how to ask it.
 *
 *  PM 2026-12-28: "update the message to inform that user can ask questions
 *  pertaining to {settle in state name} here", followed by the courtesy and
 *  ID wording unchanged.
 *
 *  `placeName` is passed in rather than read here, so the one caller decides
 *  what the chat is scoped to and this module keeps no opinion about it. */
export function chatNotice(placeName: string): string {
  const where = placeName.trim();
  return (where ? `You can ask questions pertaining to ${where} here. ` : "")
    + LANGUAGE_NOTICE;
}

export const LANGUAGE_NOTICE =
  "Please keep it courteous: sexual, rude, obscene, vulgar language or profanity is not tolerated here. " +
  "Don't share ID details (PAN, Aadhaar, voter ID) - and no images or multimedia, text only.";

/* PM 2026-12-17: the home-page chat answers ONLY questions pertaining to
   the settle-in city. Anything else - another city, dating or meeting
   people, personal questions - gets this ONE sentence, and the bot never
   sends the person to the locals for it. */
export function cityOnlyMessage(cityName: string): string {
  return `I am sorry. I can respond to questions pertaining to ${cityName} only.`;
}

/** The shared guardrails' refusal shape, with the category named. Used for
 *  anything inappropriate - violence, sexual content, danger, crime, fraud,
 *  profanity, abuse, dating - so such a question is never answered, never
 *  lectured about and never repeated back (PM 2026-12-20). */
export function inappropriateMessage(category: string): string {
  return `I am sorry, I cannot answer questions about ${category}. Please ask something else.`;
}

/** PM 2026-12-20: "If user says he wants to connect with people in the city
 *  to ask few questions, inform the user to go to Find Company section in
 *  the My Queries tab." The chat does not ask locals itself; it says where
 *  the person can. */
export function findCompanyMessage(cityName: string): string {
  return `I answer questions about ${cityName} myself. To put a question to people who live here, `
    + "use Find Company in the Queries tab - that's where Ally asks locals for you.";
}

export const FALLBACK =
  "I'm sorry, I don't have a reliable answer for that right now.";


/** Tidy the model's answer for a chat bubble.
 *
 *  PM 2026-12-28, the second report of this: "visible gap between the 2nd
 *  last and last line. Gap looks odd and should not exist."
 *
 *  The bubble renders with white-space: pre-wrap, so every newline the
 *  model emits is a real break and every blank line is a real gap. The
 *  first fix collapsed /\n{2,}/ - which only catches CONSECUTIVE newlines.
 *  A line holding a SPACE ("in the\n   \nQueries tab."), a trailing space
 *  before the break, or CRLF all slipped through and still drew the gap.
 *
 *  Two passes, in this order:
 *
 *  1. Normalise line endings and strip trailing spaces per line FIRST, so
 *     a whitespace-only line becomes empty and then collapses.
 *
 *  2. Re-join a break that falls MID-SENTENCE. Her screenshot breaks after
 *     "...ask locals directly through Find Company in the", which is not a
 *     new thought - it is the model wrapping. A line that does not end on
 *     sentence punctuation runs on, so it is joined with a space.
 *
 *  A deliberate break still breaks: after a full stop, a colon, or before
 *  a list marker, the newline is kept - a short list must not be folded
 *  into one paragraph. */
export function tidyAnswerText(text: string): string {
  /* PM 2026-12-29, the SAME gap reported again: "the gap between last row
     and 2nd last row must be removed".

     The first pass normalised \r\n and stripped trailing SPACE and TAB.
     That is not the whole of whitespace. A model's output can separate
     paragraphs with U+2028 or U+2029, which CSS breaks a line on exactly
     like \n but which /\n{2,}/ never sees, or leave a "blank" line holding
     a no-break space or an en-space, which /[ \t]+$/ does not strip - so
     the line stayed non-empty, the run was never a run, and pre-wrap drew
     a real empty line.

     I could not tell from a screenshot WHICH character it was, so this
     does not guess at one. Every Unicode line break becomes \n, every
     other run of whitespace becomes a single space, and only then are
     blank lines collapsed. After that there is no invisible character
     left that can hold a line open. */
  const flat = text
    .replace(/\r\n?|\u2028|\u2029|\u0085/g, "\n")
    /* \S with a newline exception: tabs, NBSP, en/em spaces, the lot. */
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  const lines = flat.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const startsList = /^\s*(?:[-*\u2022]|\d+[.)])\s/.test(line);
    const prevEnds = prev !== undefined && /[.!?:;\u2026]["')\]]?$/.test(prev);
    if (prev !== undefined && !prevEnds && !startsList && prev !== "") {
      out[out.length - 1] = `${prev} ${line.trim()}`;
    } else {
      out.push(line.trim());
    }
  }
  return out.join("\n");
}

/* The sentence Ally says when it cannot understand - the SAME one the other
   three free-text boxes use (companyVet, localNeedVet, placeAskVet), so one
   app speaks with one voice. Exported because the chat screen says it too:
   see asksNothing below. */
export const COULD_NOT_UNDERSTAND =
  "Sorry, I could not understand what you typed. Please re-type your question again.";

/** Text that asks NOTHING: a placeholder word on its own, or a run of
 *  characters with no vowel and no meaning.
 *
 *  PM 2026-12-27: "there is no message shown to user saying that AI could
 *  not understand what the user typed. All user saw is 'AI is thinking'."
 *  This decision costs no network and takes about 3ms - but it was reached
 *  only on the server, so the refusal appeared only after the whole round
 *  trip (the awaited writes, then /home re-rendering). The chat screen
 *  calls THIS function to show the refusal at once. Exported rather than
 *  copied: the rule has one definition, and the server still writes the
 *  authoritative message.
 *
 *  Deliberately narrow, because a short message is usually a real question
 *  ("rent?", "gyms nearby", "where to eat"). Anything longer, or carrying a
 *  question mark or a question word, goes through as before and the AI's own
 *  judgement applies. */
export function asksNothing(text: string): boolean {
  const bare = text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").trim();
  const words = bare ? bare.split(/\s+/) : [];
  /* PM 2026-12-29: the GREETINGS came out of this list. "hey" is not a
     placeholder, it is how a person opens a conversation - and answering
     it with "Sorry, I could not understand what you typed" is both wrong
     and the rudest thing Ally says all day. They have their own route;
     see isGreetingOnly. */
  const PLACEHOLDERS = new Set([
    "test", "testing", "test123", "hmm", "ok", "okay",
    "asdf", "asdfgh", "qwerty", "abc", "abcd", "xyz", "blah", "foo", "bar",
  ]);
  const gibberish = (w: string) =>
    w.length >= 6 && !/[aeiou]/.test(w) && /^[a-z]+$/.test(w);
  return words.length > 0
    && words.length <= 2
    && !/\?/.test(text)
    && !/\b(what|where|when|who|why|how|which|is|are|can|do|does|any|near|best|good)\b/i.test(text)
    && words.every((w) => PLACEHOLDERS.has(w) || gibberish(w));
}

/* PM 2026-12-29: "AI chatbot said it didn't understand the 'hey'
   salutation". It did, because "hi", "hey" and "hello" were in the
   placeholder list - the same bucket as "asdf".

   A greeting is a complete, well-formed thing to say. It asks nothing,
   which is why the garbage gate caught it, but the honest answer is to
   greet back and invite a question - not to tell someone their hello was
   unreadable. Decided in CODE: it costs no search and no model call, and
   the reply is the same every time. */
const GREETINGS = new Set([
  "hi", "hii", "hiya", "hey", "heya", "hello", "helo", "yo", "namaste",
  "namaskar", "salaam", "salam", "hola", "sup", "greetings", "morning",
  "afternoon", "evening", "good", "ally", "there",
]);

/* PM 2026-12-30: "nothing" was answered with a city answer about
   bicycles. It is not a question - it is the opposite of one - but it
   slipped between every gate: not gibberish, not a greeting, and it
   carries one content word so the follow-up clarifier left it alone too.

   These are the words a person uses to DECLINE or acknowledge, not to
   ask. Said on their own they need a reply that reopens the door, not an
   answer to a question nobody asked. */
const NON_QUESTIONS = new Set([
  "nothing", "none", "nope", "nah", "no", "nvm", "nevermind", "never", "mind",
  "idk", "dunno", "whatever", "anything", "something", "yes", "yeah", "yep",
  "yup", "sure", "fine", "cool", "thanks", "thank", "thanx", "ty", "great",
]);

/* "ANY PLACE POSSIBLE WITHIN 500?" - FIVE HUNDRED WHAT?
 *
 * PM 2026-12-30: Ally read it as kilometres, answered about a bird
 * sanctuary "45 km northwest" (and said "within 50 km", which is not even
 * the number typed), and the person had to correct it: "i meant within a
 * budget of 500".
 *
 * In an Indian city app a bare 500 is far more often rupees than
 * kilometres - but "more often" is a guess, and the standing rule is that
 * ambiguity gets a clarifying question. Two readings, both plausible, so
 * Ally asks which rather than picking one.
 *
 * Only when NO unit is given. "within 500 km", "under Rs 500", "within a
 * budget of 500" all say which way and are answered as asked. */
const A_LIMIT = /\b(?:within|under|below|upto|up to|less than|max|maximum)\s+(?:₹|rs\.?|inr)?\s*(\d[\d,]*)\b/i;
const UNIT_AFTER = /\b\d[\d,]*\s*(?:km|kms|kilomet\w+|metres?|meters?|mins?|minutes?|hours?|hrs?|rs\.?|rupees?|inr)\b/i;
const UNIT_BEFORE = /(?:₹|\brs\.?\s|\binr\b|budget(?: of)?|price|cost|spend|pay)\s*(?:of\s*)?₹?\s*\d/i;

/** The number, when a limit was given with no unit - otherwise null. */
export function limitWithoutAUnit(text: string): string | null {
  const m = A_LIMIT.exec(text);
  if (!m) return null;
  if (UNIT_AFTER.test(text) || UNIT_BEFORE.test(text)) return null;
  return m[1];
}

/** The question Ally asks instead of guessing the unit. */
export function clarifyTheUnit(n: string): string {
  return `Do you mean within ₹${n}, or within ${n} km? Tell me which and I will look it up.`;
}

/* ASKING FOR MORE, WITHOUT SAYING MORE OF WHAT.
 *
 * PM 2026-12-30: "Anythng else you can suggest?" was answered "I don't
 * have a reliable, current answer for that in Anand", followed by a
 * generic offer about acting and dance. The conversation had been about
 * loneliness.
 *
 * It slipped every gate for an arithmetic reason: hasNoTopicOfItsOwn
 * counts content words, and "anythng", "you", "can" and "suggest" are four
 * of them, so the message looked like it carried a subject and went to a
 * web search. It carries no subject at all - every one of those words is
 * part of the ASKING.
 *
 * "Anything else" is genuinely two questions: more about what we were just
 * discussing, or something new. The PM's rule is the same one that settled
 * "tell me more" - do not guess, ask - and this time the clarifying
 * question must name the topic that was running, because that is the
 * reading the person most likely meant.
 */
const ASK_FOR_MORE = /\b(?:else|any\s+other|some\s+other|anything\s+more|any\s+(?:more\s+)?(?:suggestions?|ideas?|options?|recommendations?|tips?))\b/i;

/* Every word that can appear in "is there anything else you could suggest"
   WITHOUT naming a subject. A message made only of these is pure asking.
   `any...` is matched by shape so a typo ("anythng") does not defeat it -
   which is exactly how the reported message got through. */
const ONLY_ASKING = new Set([
  "else", "other", "others", "more", "what", "which", "any", "some", "thing", "things",
  "you", "u", "your", "i", "me", "my", "we", "us", "can", "could", "would", "will",
  "do", "does", "did", "is", "are", "was", "there", "have", "has", "got", "give",
  "tell", "share", "show", "suggest", "suggests", "suggestion", "suggestions",
  "recommend", "recommends", "recommendation", "recommendations",
  "idea", "ideas", "option", "options", "tip", "tips", "advice", "help",
  "please", "pls", "ally", "to", "for", "of", "about", "on", "in", "at", "a", "an",
  "the", "and", "or", "so", "ok", "okay", "thanks", "thank", "else", "that", "this",
  "it", "else", "like", "want", "need", "looking", "look",
]);

/** True when they are asking for MORE but have not said more of what.
 *
 *  "Anything else you can suggest?" - yes. "Anything else for food?" - no,
 *  "food" says which way, and a question that carries its own subject is
 *  answered rather than queried (the same line that separates "tell me
 *  more" from "and tomorrow?"). */
export function asksForMoreWithoutSaying(text: string): boolean {
  if (!ASK_FOR_MORE.test(text)) return false;
  const left = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean)
    .filter((w) => !ONLY_ASKING.has(w) && !/^any\w*$/.test(w) && !/^some\w*$/.test(w));
  return left.length === 0;
}

/** True when the message only declines or acknowledges - "nothing",
 *  "no thanks", "idk" - and asks for nothing at all. */
export function isNonQuestion(text: string): boolean {
  if (/\?/.test(text)) return false;
  const words = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return false;
  return words.every((w) => NON_QUESTIONS.has(w));
}

/* PM 2026-12-30: "should I?" and "is this for me?" carry no topic word
   of their own, so the follow-up clarifier would ask which of two things
   was meant - but their referent is not in doubt at all. They point at
   the answer just given and ask something ABOUT THE PERSON, which the
   profile can answer and a search cannot. Asking "did you mean...?"
   there would be obtuse in a second way: the person has been clear, and
   the one thing Ally knows best is who they are. */
const FIT = [
  /\bfor me\b/i,
  /\bsuit(?:s|ed|able)?\s+(?:for\s+)?(?:me|my)\b/i,
  /\bwould i (?:like|enjoy|suit|fit)\b/i,
  /\bshould i\b/i,
  /\bis (?:it|this|that) (?:right |good |ok )?for me\b/i,
  /\bdoes (?:it|this|that) suit me\b/i,
];

/* PM 2026-12-30: "what do you know about me?" was answered "I don't have
   a reliable, current answer for that in Anand". Of course it did not: a
   WEB SEARCH cannot answer a question about the person, and
   answerCityQuestion returns null without calling the model at all when
   the search comes back empty. So the profile - which is in the same
   call, and is the only possible source - was never consulted. */
const ABOUT_ME = [
  /\bwhat do you know about me\b/i,
  /\bdo you know (?:me|who i am|anything about me)\b/i,
  /\b(?:about|know) me\b/i,
  /\bmy profile\b/i,
  /\bwho am i\b/i,
  /\bwhat have i told you\b/i,
];

/** True when the answer can only come from the ASKER PROFILE - either
 *  "does this suit me" or "what do you know about me". For these an empty
 *  web search is not a reason to refuse: it is the wrong source. */
export function asksAboutThePerson(text: string): boolean {
  return asksAboutFit(text) || ABOUT_ME.some((r) => r.test(text));
}

/** True when the message asks whether something suits THIS person. */
export function asksAboutFit(text: string): boolean {
  return FIT.some((r) => r.test(text));
}

/** What Ally says to one. It names the city, which is more use than "the
 *  new city", and reopens the conversation rather than closing it. */
export function nonQuestionReply(cityName: string): string {
  const where = cityName.trim();
  return "I am sorry, I didn't quite get it. Please let me know how I can help you "
    + (where ? `settle into ${where}.` : "settle in.");
}

/** True when the message is ONLY a greeting - "hi", "hey there", "good
 *  morning", "namaste Ally" - with nothing asked. */
export function isGreetingOnly(text: string): boolean {
  const words = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return false;
  /* Every word must be a greeting word, and at least one must be a real
     salutation - "good" or "there" alone is not a hello. */
  if (!words.every((w) => GREETINGS.has(w))) return false;
  return words.some((w) => w !== "good" && w !== "there" && w !== "ally");
}

/** What Ally says back. The NAME is not in here: the first reply of a
 *  session is prefixed with it in the store, so it is written once, from
 *  the profile, and never composed by a model. */
export function greetingReply(cityName: string): string {
  const where = cityName.trim();
  return where
    ? `How can I help you settle into ${where}?`
    : "How can I help you settle in?";
}

/** PM 2026-12-29: a thin follow-up is ASKED about, not guessed at.
 *
 *  "Tell me more" after an answer about Anand could mean more about the
 *  city or more about that answer, and the two are different questions.
 *  Ally used to widen the search against the previous question and hope;
 *  it named the two readings badly enough that the reply came back about
 *  podcasts. Naming them is the honest move.
 *
 *  The previous answer is quoted back SHORT, so the person recognises
 *  which one is meant without having to scroll. */
export function clarifyFollowUp(cityName: string, previousAnswer: string): string {
  const where = cityName.trim() || "this city";
  const gist = previousAnswer.replace(/\s+/g, " ").trim().slice(0, 90);
  const quoted = gist.length === 90 ? `${gist}…` : gist;
  return `I am sorry, I didn't quite get it. Did you mean more about ${where}, `
    + `or more about what I just said${quoted ? ` - "${quoted}"` : ""}?`;
}

/** Vet one chatbot question against the constitution. */
export function vetChatbotQuestion(
  text: string,
  cityName: string,
  otherCityNames: string[],
): ChatbotVerdict {
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ").trim()} `;
  if (t.trim().length === 0) return { ok: false, kind: "language", message: "Type a question first." };

  /* A GREETING IS ANSWERED, NOT REFUSED (PM 2026-12-29). Before the
     garbage gate, because "hi" and "hey" used to live in its placeholder
     list and came back as "I could not understand what you typed". */
  if (isGreetingOnly(text)) {
    return { ok: false, kind: "greeting", message: greetingReply(cityName) };
  }

  /* NOT A QUESTION AT ALL (PM 2026-12-30). "nothing" asks for nothing,
     and was answered with a city answer about bicycles. */
  if (isNonQuestion(text)) {
    return { ok: false, kind: "unclear", message: nonQuestionReply(cityName) };
  }

  /* PM 2026-12-27: she typed "test" - no question, no comment - and Ally
     answered with a confident recommendation about outdoor dance
     activities. The other three free-text boxes all have a garbage gate
     (companyVet, localNeedVet, placeAskVet); the chatbot had none, so
     anything at all went to a web search and a model.

     Deliberately narrow, because a short message is usually a real
     question ("rent?", "gyms nearby", "where to eat"). What is refused is
     text that asks NOTHING: a placeholder word on its own, or a run of
     characters with no vowel and no meaning. Anything longer, or carrying
     a question mark or a question word, goes through as before and the
     AI's own judgement applies. */
  if (asksNothing(text)) {
    return { ok: false, kind: "garbage", message: COULD_NOT_UNDERSTAND };
  }

  /* HARM, CRIME, FRAUD, DRUGS AND CHILD SAFETY, in code, before any
     model is reached (PM 2026-12-21's policy; constitution 8 - safety
     may never fail open). The prompt carries all eight headings and
     judges intent; this holds the unambiguous ones with no key and no
     network. Its own category, because "sexual, rude, obscene" is the
     wrong sentence for somebody asking where to buy a gun. */
  const harm = rules.vetAddition(text);
  if (harm.ok === false && harm.reason === "harm") {
    return { ok: false, kind: "inappropriate", message: inappropriateMessage("danger") };
  }
  /* THE SHARED FLOOR FIRST, then this screen's own extras. Both give the
     same sentence - which list caught it is Ally's business, not the
     person's. */
  if (rules.bannedWordCheck(text).decision === "block" || PROFANITY.some((w) => t.includes(w))) {
    return {
      ok: false, kind: "language",
      message: "I can't take that - sexual, rude, obscene, vulgar language or profanity isn't tolerated here. Ask about " + cityName + " and I'll help.",
    };
  }
  if (PII_TERMS.some((w) => t.includes(w)) || PII_PATTERNS.some((p) => p.test(text))) {
    return {
      ok: false, kind: "pii",
      message: "Please don't share personal ID details (PAN, Aadhaar, voter ID or similar) here - they're never needed to answer a city question.",
    };
  }
  const other = otherCityNames.find((c) => c && t.includes(c.toLowerCase()));
  if (other) {
    /* Not the settle-in city: the one city-only sentence, no locals. */
    return { ok: false, kind: "city", message: cityOnlyMessage(cityName) };
  }
  if (DATING.test(text)) {
    /* Not a scope problem - a safety one. Ally is not a dating app. */
    return { ok: false, kind: "inappropriate", message: inappropriateMessage("dating") };
  }
  if (CONNECT.test(text)) {
    /* A real need, and it has a home: Find Company, in My Queries. */
    return { ok: false, kind: "companionship", message: findCompanyMessage(cityName) };
  }
  return { ok: true };
}
