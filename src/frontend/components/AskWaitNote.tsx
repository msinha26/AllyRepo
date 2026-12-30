"use client";

/* The Ask form's wait card, naming whoever is actually about to be told.
 *
 * SavingNote takes a plain string, and this heading is not knowable on
 * the server: it depends on what is selected in the browser right now
 * (PM 2026-12-30 - the loader named "Adarsh Nagar", the first area of the
 * city's list, for someone who had picked five other areas). */

import { SavingNote } from "./SavingNote";
import { audiencePhrase, useAskAudience } from "./AskAudience";

export function AskWaitNote({
  initial, notifiesLocals,
}: {
  initial: readonly string[];
  notifiesLocals: boolean;
}) {
  const names = useAskAudience(initial);
  return (
    <SavingNote
      heading={
        notifiesLocals
          ? `Please wait while we notify ${audiencePhrase(names)} of your query.`
          : "Please wait while we send your question."
      }
      sub={null}
    />
  );
}
