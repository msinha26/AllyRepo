/* Pure formatting helpers. In their own module, not in a "use client" file,
   so Server Components can call them too. */

/** PM 2027-01-02: the voice rule says Ally never writes an em/en dash, but a
 *  model can still emit one - so model-generated text is normalized at the
 *  boundary: em dash and en dash become a plain hyphen. */
export function plainDash(s: string): string {
  return s.replace(/[\u2014\u2013]/g, "-");
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`;
}

export function formatTravel(
  seconds: number | null | undefined,
  mode?: TravelMode | null,
  estimated?: boolean,
): string {
  if (!seconds) return "";
  const label = mode ? TRAVEL_MODE_LABEL[mode] : null;
  return `${Math.round(seconds / 60)} min away${label ? ` by ${label}` : ""}${estimated ? " (estimated)" : ""}`;
}

/* The three ways around Bengaluru. The label is what the person reads; the
   keys are what the Routes API answered. */
export type TravelMode = "walk" | "twoWheeler" | "car";
export const TRAVEL_MODE_LABEL: Record<TravelMode, string> = {
  walk: "walk",
  twoWheeler: "2-wheeler",
  car: "car",
};

/** The mode worth showing: a walk if it is genuinely walkable, otherwise the
    2-wheeler time (the everyday mode here), otherwise the car. A null mode
    means no mode answered, which renders as the bare distance. */
export function preferredTravelMode(seconds: {
  walk: number | null;
  twoWheeler: number | null;
  car: number | null;
}): { mode: TravelMode; seconds: number } | null {
  const WALKABLE_S = 15 * 60;
  if (seconds.walk !== null && seconds.walk <= WALKABLE_S) return { mode: "walk", seconds: seconds.walk };
  if (seconds.twoWheeler !== null) return { mode: "twoWheeler", seconds: seconds.twoWheeler };
  if (seconds.car !== null) return { mode: "car", seconds: seconds.car };
  if (seconds.walk !== null) return { mode: "walk", seconds: seconds.walk };
  return null;
}

/* ---- what the place is useful for -----------------------------------------
   Built from the API's own categories (never from a model's imagination,
   PRD 13.2): one line the person can read in a second. A metro station is
   called a metro station and a railway station a railway station; what
   Google's reviews say the place is good for rides along when it
   exists. */
/* Transport is resolved FIRST and across EVERY category, most specific
   kind before the general one.

   PM report 2026-12-07: a card called Baghajatin "a metro stop for
   getting across the city". Baghajatin has no metro - it is a suburban
   railway halt on the Sealdah Main line, and the nearest metro is Kavi
   Subhash about 3 km away. Google's own type for it is `train_station`.
   One regex collapsed metro, subway, transit, train_station and
   transport into the single line "A metro stop", so the card contradicted
   the very categories it claims to be built from (PRD 13.2), and
   invented a station that is not there (constitution rule 1).

   Why these cannot live in USEFUL_FOR: that loop runs CATEGORY-outer,
   so the first category Google happens to list decides the answer. A
   railway halt comes back as both `train_station` and the generic
   `transit_station`, and whichever came first would win. Specificity
   has to beat ordering, so this list is scanned pattern-outer.

   `subway_station`, never a bare `subway`, so a sandwich shop is never
   mistaken for a station. */
const TRANSPORT: Array<[RegExp, string]> = [
  [/subway_station|metro/, "A metro station - for getting across the city"],
  [/light_rail|tram/, "A tram stop - for getting across the city"],
  [/train_station|railway_station|railway/, "A railway station - for trains in and out of the city"],
  [/bus_station|bus_stop/, "A bus stop - for getting across the city"],
  [/taxi/, "A taxi stand"],
  [/ferry/, "A ferry ghat"],
  /* Only when nothing above said WHICH kind. Never names a mode. */
  [/transit|transport/, "A public transport stop - for getting across the city"],
];

const USEFUL_FOR: Array<[RegExp, string]> = [
  [/grocery|supermarket|essentials/, "Daily groceries and fresh produce"],
  [/pharmacy|drugstore/, "Medicines and first aid"],
  [/cafe|coffee/, "Coffee, snacks and a table to sit at"],
  [/restaurant|food|meal|dinner/, "Meals out, from quick bites to dinner"],
  [/mall|shopping|clothing|store/, "Shopping across many stores"],
  [/gym|fitness/, "Workouts and fitness classes"],
  [/park|garden|walk/, "Walks, runs and open air"],
  [/library|bookshop|book/, "Quiet reading and study space"],
  [/salon|spa|beauty/, "Hair, grooming and self-care"],
  [/school|college|university/, "Study and classes"],
  [/hospital|clinic|doctor|dentist/, "Medical care and appointments"],
  [/atm|bank/, "Money: cash and banking"],
  [/worship|temple|mosque|church/, "A quiet place to pray"],
];

/* ------------------------------------------------ place type labels --- */

/* PM 2026-12-29: the bookmarks screen printed Google's raw type strings -
   "shoe_store · point_of_interest", "indian_restaurant · restaurant". Those
   are machine keys. Nobody says "point underscore of underscore interest".

   Three things happen here, in order:
     1. Google's structural types are dropped. They are true of almost every
        result and say nothing about the place.
     2. A generic type is dropped when a more specific one is present. The
        test is structural, not a list: "store" is a suffix of "shoe_store",
        "restaurant" of "indian_restaurant", so the parent is redundant.
     3. What is left is named. A short table covers the ones whose plain
        reading is wrong or ugly; everything else just loses its
        underscores and gains a capital. No type is invented and none is
        renamed into something it is not - a shoe shop is a shoe shop. */
const TYPE_NOISE = new Set([
  "point_of_interest", "establishment", "premise", "subpremise",
  "geocode", "political", "food", "health", "finance", "general_contractor",
]);

const TYPE_LABEL: Record<string, string> = {
  atm: "ATM",
  shoe_store: "Shoe shop",
  clothing_store: "Clothes shop",
  grocery_store: "Grocery shop",
  convenience_store: "Corner shop",
  medical_lab: "Testing lab",
  doctor: "Doctor",
  primary_school: "Primary school",
  secondary_school: "Secondary school",
  university: "University",
  meal_takeaway: "Takeaway",
  transit_station: "Transport stop",
  veterinary_care: "Vet",
  book_store: "Bookshop",
  shopping_mall: "Mall",
};

function humaniseType(t: string): string {
  const words = t.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Google place types, as something a person would actually read.
 *  Returns at most `max` labels, most specific first, de-duplicated. */
export function placeTypeLabels(types: readonly string[], max = 2): string[] {
  const kept = types.filter((t) => t && !TYPE_NOISE.has(t));
  /* A parent type adds nothing beside its own child. */
  const specific = kept.filter((t) => !kept.some((o) => o !== t && o.endsWith(`_${t}`)));
  const out: string[] = [];
  for (const t of specific) {
    const label = TYPE_LABEL[t] ?? humaniseType(t);
    if (!out.includes(label)) out.push(label);
    if (out.length === max) break;
  }
  return out;
}

export function usefulFor(categories: string[], reviewSummary?: string | null): string {
  const lower = categories.map((c) => c.toLowerCase());
  for (const [pattern, line] of TRANSPORT) {
    if (lower.some((c) => pattern.test(c))) return line;
  }
  for (const c of categories) {
    for (const [pattern, line] of USEFUL_FOR) {
      if (pattern.test(c.toLowerCase())) return line;
    }
  }
  /* No category Ally knows. The reviews are still the API's own summary, so
     quoting what they say is a fact, not a guess. */
  if (reviewSummary && reviewSummary.trim().length > 0) return reviewSummary.trim();
  return "Somewhere to check out";
}

export function formatRupees(minor: number | null): string {
  return minor === null ? "not set" : `₹${(minor / 100).toFixed(0)}`;
}

/* Every language the onboarding answer can store (store.ts's name-to-code
   map is the closed set). One shared source of truth: no screen keeps its
   own partial map any more - that is exactly how "pa" and "bn" ended up
   shown as raw codes (PM 2026-12-09: "also fix why invalid language such
   as pa and bn is shown" - the codes were never invalid, the NAME MAP
   was incomplete). */
/* PM 2026-12-30: the codes the onboarding answer can produce all need a
   name here, or the profile shows a code. The reader must see the
   language, never "bho". A code with no entry falls back to itself, which
   is why an unlisted language keeps the person's own spelling upstream. */
export const LANG: Record<string, string> = {
  en: "English", hi: "Hindi", kn: "Kannada", ta: "Tamil", te: "Telugu",
  ml: "Malayalam", mr: "Marathi", bn: "Bengali", gu: "Gujarati",
  pa: "Punjabi", ur: "Urdu", or: "Odia",
  bho: "Bhojpuri", as: "Assamese", mai: "Maithili", mag: "Magahi",
  kok: "Konkani", ne: "Nepali", sa: "Sanskrit", sd: "Sindhi",
  ks: "Kashmiri", doi: "Dogri", mni: "Manipuri", sat: "Santali",
  tcy: "Tulu", raj: "Rajasthani", bgc: "Haryanvi", hne: "Chhattisgarhi",
  mwr: "Marwari", awa: "Awadhi", brx: "Bodo",
};

/** PM rule 2026-12-09, verbatim: "Language data is incorrect: remove
 *  (conversational)". The level is a conservative storage floor, never a
 *  line to show: the display names the language and nothing else. */
export function languageLine(languages: Array<{ code: string; level: string }>): string {
  /* A code with no name of its own is shown capitalised, so a language
     Ally has not heard of still reads as a word rather than a token. */
  return languages
    .map((l) => LANG[l.code] ?? (l.code ? l.code[0].toUpperCase() + l.code.slice(1) : ""))
    .filter(Boolean)
    .join(", ");
}
