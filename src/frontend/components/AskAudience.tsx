"use client";

/* WHO IS ABOUT TO BE ASKED, named from the CURRENT selection.
 *
 * PM 2026-12-30, two reports on the same line of copy:
 *
 *   "the loader shows the area name as Adarsh Nagar" - for someone who
 *   had picked Ashok Nagar, Eklavya Colony, Ganesh Ghati, IIM Colony and
 *   Zinc Park. Adarsh Nagar is simply the FIRST area in the city's list:
 *   the ask page named `areasSnapshot()[0]` whenever the URL carried no
 *   area, so the copy was a guess, and the guess was alphabetical.
 *
 *   "in case more than one area are selected ... the loader can simply
 *   say that please wait, locals of selected area are being notified ...
 *   it's very difficult to say please wait while we notify locals of
 *   Ashok Nagar, Eklavya Colony, Ganesh Ghati, blah blah blah."
 *
 * The selection lives in the browser - it is a <select multiple> the
 * person is still editing - so a server-rendered sentence cannot know it.
 * AreaMultiSelect announces what is picked on a window event (the same
 * idiom the plan screen already uses for its filter and progress), and
 * every line that names the audience listens.
 *
 * ONE area is named, because naming it is the useful thing. SEVERAL are
 * not listed, because a sentence with five area names in it is not a
 * sentence anyone reads - this is the PM's call, and only on this screen.
 */

import { useEffect, useState } from "react";

export const ASK_AREAS_EVENT = "ally:ask-areas";

/** "locals of Ashok Nagar" / "locals of the selected areas". */
export function audiencePhrase(names: readonly string[]): string {
  if (names.length === 1) return `locals of ${names[0]}`;
  if (names.length > 1) return "locals of the selected areas";
  /* Nothing picked yet: Ally must not name an area it was not given. */
  return "locals of the area you pick";
}

/** The live selection, seeded by whatever the server already knew. */
export function useAskAudience(initial: readonly string[]): string[] {
  const [names, setNames] = useState<string[]>([...initial]);
  useEffect(() => {
    const onPick = (e: Event) => {
      const detail = (e as CustomEvent<{ names?: unknown }>).detail;
      if (Array.isArray(detail?.names)) setNames(detail.names.map(String));
    };
    window.addEventListener(ASK_AREAS_EVENT, onPick);
    return () => window.removeEventListener(ASK_AREAS_EVENT, onPick);
  }, []);
  return names;
}

/** One sentence that names the audience, kept in step with the selection. */
export function AskAudience({
  initial, before, after,
}: {
  initial: readonly string[];
  before: string;
  after: string;
}) {
  const names = useAskAudience(initial);
  return <>{before}{audiencePhrase(names)}{after}</>;
}
