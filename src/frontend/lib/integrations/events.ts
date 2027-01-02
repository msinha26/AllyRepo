/* Events - a web search, because there is no events API.

   PRD 10.3: no public API or MCP from District or BookMyShow, and Ally never
   copies a listing or scrapes a ticketing site (PRD 6.4). So it searches, and
   links out to the original.

   FOUR THINGS ARE REQUIRED of every event: a title, a date, a place and a
   WORKING booking link. Missing any one and the event is dropped - a date
   with nowhere to book is not an event, it is a rumour.

   With no key the product runs with places only. That is the PRD's own
   documented fallback (PRD 5.7), not a failure state. */

import * as seed from "../seed.ts";
import * as areas from "../areas.ts";
import type { EventResult, EventsClient } from "./types.ts";

export const EVENTS_SOURCE_NAME = "Events, from a web search";

function withinWindow(startsAt: string, lookaheadDays: number): boolean {
  const t = new Date(startsAt).getTime();
  if (!Number.isFinite(t)) return false;
  /* Today to lookahead only. Past events are dropped (PRD 11.5). */
  return t >= Date.now() - 86_400_000 && t <= Date.now() + lookaheadDays * 86_400_000;
}

function complete(e: Partial<EventResult>): e is EventResult {
  return Boolean(e.title?.trim() && e.startsAt?.trim() && e.placeName?.trim() && e.bookingUrl?.trim());
}

/**
 * One search result to an event, or null.
 *
 * VERIFIED AGAINST LIVE BRAVE, 2026-12-02. A web search for "events in HSR
 * Layout this week" returns web pages ABOUT events - listing sites, city
 * guides, and in one case a news story about an assault. Not one carried a
 * venue or a booking link, and `age` / `page_age` is when the PAGE was
 * published, not when anything happens.
 *
 * So a bare search result can never become an event. It is promoted only
 * when the result carries STRUCTURED event data - a real start time and a
 * real venue - which in practice means schema.org `Event` markup read from
 * the page itself. Until that extraction step exists this returns null for
 * everything a plain web search produces, which is the correct answer: an
 * invented date on a page Ally has not read is exactly the kind of fact the
 * grounding rule exists to prevent (PRD 11.5, 13.2).
 */
export function eventFromSearchResult(raw: {
  title?: string;
  url?: string;
  age?: string;
  page_age?: string;
  /** Structured event data, when a later extraction step has supplied it. */
  event?: { startsAt?: string; placeName?: string };
}): EventResult | null {
  const title = raw.title?.trim();
  const bookingUrl = raw.url?.trim();
  const startsAt = raw.event?.startsAt?.trim();
  const placeName = raw.event?.placeName?.trim();

  /* All four, or nothing. A date with nowhere to book is not an event, and
     `age` is explicitly NOT a substitute for a start time. */
  if (!title || !bookingUrl || !startsAt || !placeName) return null;

  const t = new Date(startsAt).getTime();
  if (!Number.isFinite(t)) return null;
  /* Already over is not an event, whatever the search window is. The day of
     grace covers an event running this evening (PRD 11.5). */
  if (t < Date.now() - 86_400_000) return null;

  return { title, startsAt, placeName, bookingUrl };
}

/** PM 2026-12-27: read one result page's schema.org Event JSON-LD and map it
 *  to events. Bounded (6 s per page); any failure yields [] - a page Ally
 *  cannot read never invents a date (PRD 11.5, 13.2). */
/* IS THIS EVENT WHERE THE PERSON IS?
 *
 * PM 2026-12-30: "Evaluate why event which is happening in Hyderabad is
 * shown while the area which is the settle-in area is Udaipur ... let me
 * know why someone who settled in or is planning to settle in Udaipur is
 * shown an event which is happening in Hyderabad."
 *
 * Because nothing asked. The page's own schema.org location was parsed,
 * printed on the card ("Happening at Hyderabad, India") and never
 * compared with the city - under a rail headed "Coming up near you".
 *
 * Anchoring the query to the city makes the right events more likely; it
 * cannot make a wrong one impossible, because a search engine answers
 * what it likes. This is the part that can: the event's OWN stated place
 * has to name the city or the area, or Ally does not show it.
 *
 * An event with no city to check against is let through unchanged - that
 * is the stub's path and the tests', and a missing city is not evidence
 * the event is far away.
 *
 * Matched on the whole word, so "Anand" does not pass "Anandpur", and
 * accent/case differences are folded first.
 */
export function isWhereTheyAre(
  placeName: string,
  cityName?: string,
  areaName?: string,
): boolean {
  const city = (cityName ?? "").trim();
  if (!city) return true;
  const fold = (x: string) =>
    x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const hay = ` ${fold(placeName)} `;
  const names = [city, areaName ?? ""].map(fold).filter(Boolean);
  return names.some((n) => n !== "" && hay.includes(` ${n} `));
}

async function eventsFromPage(pageUrl: string, fallbackTitle: string): Promise<EventResult[]> {
  if (!/^https:\/\//.test(pageUrl)) return [];
  try {
    const res = await fetch(pageUrl, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "text/html", "User-Agent": "AllyBot/1.0 (+event lookup)" },
    });
    if (!res.ok) return [];
    const html = (await res.text()).slice(0, 400_000);
    const out: EventResult[] = [];
    const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      let data: unknown;
      try { data = JSON.parse(m[1]); } catch { continue; }
      for (const node of [data].flat(Infinity) as Array<Record<string, unknown>>) {
        if (!node || typeof node !== "object") continue;
        const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
        if (!types.includes("Event")) continue;
        const startsAt = String(node.startDate ?? "").trim();
        const loc = node.location as { name?: unknown; address?: unknown } | undefined;
        /* PM 2027-01-01: the venue NAME alone often omits the city
           ("Lalbagh Botanical Garden"), which then failed isWhereTheyAre and
           the rail read "Nothing on just yet" where events existed. Compose
           the place from name + addressLocality + addressRegion, so the
           city check sees the full stated location. */
        const locName = String(loc && typeof loc === "object" ? loc.name ?? "" : "").trim();
        const addr = loc && typeof loc === "object" && loc.address && typeof loc.address === "object"
          ? loc.address as Record<string, unknown> : {};
        const placeName = [locName, String(addr.addressLocality ?? "").trim(), String(addr.addressRegion ?? "").trim()]
          .filter(Boolean).join(", ");
        const title = String(node.name ?? "").trim() || fallbackTitle;
        const t = new Date(startsAt).getTime();
        if (!title || !startsAt || !placeName || !Number.isFinite(t)) continue;
        out.push({ title, startsAt, placeName, bookingUrl: pageUrl });
      }
    }
    return out;
  } catch {
    return [];
  }
}

const stub: EventsClient = {
  async search({ areaName, lookaheadDays }) {
    const area = areas.areaByName(areaName);
    const events = seed.events
      .filter((e) => (area ? e.areaId === area.id : true))
      .map((e) => ({ title: e.title, startsAt: e.startsAt, placeName: areaName, bookingUrl: e.bookingUrl }))
      .filter(complete)
      .filter((e) => withinWindow(e.startsAt, lookaheadDays));
    return { events, sourceName: EVENTS_SOURCE_NAME };
  },
};

function live(key: string): EventsClient {
  return {
    async search(args) {
      /* PM 2026-12-27: the person's likes shape the events query too, so the
         raw results already fit their preferences. */
      const likeQ = (args.prefs ?? []).filter(Boolean).slice(0, 3).join(" ");
      /* PM 2026-12-30: this asked for "events in {areaName}" - a
         NEIGHBOURHOOD name. A search engine cannot place "Aala Ki Dhani",
         so it answered nationally and a Hyderabad New Year party came
         back for someone in Udaipur. The city anchors the query; the area
         still narrows it when there is one. */
      const where = [args.landmark?.trim() || args.areaName, args.cityName]
        .map((x) => (x ?? "").trim()).filter(Boolean)
        .filter((x, i, all) => all.indexOf(x) === i).join(" ");
      /* PM 2027-01-02: "this month", not "this week" - the acceptance
         window is 30 days (EVENTS_LOOKAHEAD_DAYS), so the query must not
         ask the engine for a week only. */
      const q = `events in ${where} this month${likeQ ? ` ${likeQ}` : ""}`;
      try {
        const res = await fetch(
          `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&freshness=pm`,
          { headers: { "X-Subscription-Token": key, Accept: "application/json" } },
        );
        if (!res.ok) throw new Error(`brave ${res.status}`);

        const body = (await res.json()) as {
          web?: { results?: Array<{ title?: string; url?: string; age?: string; page_age?: string }> };
        };

        /* Incomplete is dropped, never patched. Today this drops everything a
           plain web search returns - see eventFromSearchResult. */
        /* PM 2026-12-27: a bare web result carries no event date, so
           eventFromSearchResult alone dropped EVERYTHING and the rail was
           always empty. Now the top result pages are read for their
           schema.org Event JSON-LD (startDate + location); the page URL is
           the booking link. */
        const results = (body.web?.results ?? []).slice(0, 8);
        const fromSearch = results
          .map(eventFromSearchResult)
          .filter((e): e is EventResult => e !== null);
        const fromPages = (
          await Promise.allSettled(results.slice(0, 6).map((r) => eventsFromPage(String(r.url ?? ""), String(r.title ?? ""))))
        ).flatMap((r) => (r.status === "fulfilled" ? r.value : []));
        const seen = new Set<string>();
        const events = [...fromSearch, ...fromPages]
          .filter((e) => (seen.has(e.bookingUrl) ? false : (seen.add(e.bookingUrl), true)))
          .filter((e) => withinWindow(e.startsAt, args.lookaheadDays))
          /* The event's own stated place has to be this city, or the rail
             would be telling someone in Udaipur about a Hyderabad party
             under the words "near you" (PM 2026-12-30). */
          /* PM 2027-01-02: match the landmark (or the clean area name) as a
             single word - NOT the combined "Lalbagh, VV Puram" string,
             which no venue name contains. */
          .filter((e) => isWhereTheyAre(e.placeName, args.cityName, args.landmark?.trim() || args.areaName));

        return { events, sourceName: EVENTS_SOURCE_NAME };
      } catch {
        return { events: [], sourceName: EVENTS_SOURCE_NAME };
      }
    },
  };
}

/** The client a test injected, so the suites have deterministic events. */
let eventsClientForTests: EventsClient | null = null;
export function setEventsClientForTests(c: EventsClient | null): void {
  eventsClientForTests = c;
}

/** The seed-backed fixtures, for tests to inject. */
export const seedBackedEventsStubForTests: EventsClient = stub;

/** No key: NO seeded events are shown (PM rule 2026-12-03, and the PRD's
 *  own fallback: without a search provider the product runs with places
 *  only). */
const notConfigured: EventsClient = {
  async search() {
    return { events: [], sourceName: EVENTS_SOURCE_NAME };
  },
};

export function eventsClient(): EventsClient {
  if (eventsClientForTests) return eventsClientForTests;
  /* BRAVE's key, because live() authenticates to Brave Search with it as
     the X-Subscription-Token. This read GOOGLE_MAPS_SERVER_KEY until
     2026-12-20: Brave was being handed a Google Maps key, rejected it, and
     live()'s own catch turned that into an empty list - so the events rail
     was empty every time, while integrationModes() (which reads the API
     register, where the key was correctly named BRAVE_SEARCH_API_KEY)
     reported the integration live. */
  const key = process.env.BRAVE_SEARCH_API_KEY;
  return key ? live(key) : notConfigured;
}
