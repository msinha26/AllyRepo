"use client";

/* PM 2026-12-24: the ask form's "Where should Ally look?" is a
   MULTI-SELECT, max 5 areas - one question can be about several areas
   ("posted to locals of all of them"). The cap is enforced here in the
   browser AND again in askAction, so a hand-built form cannot smuggle in
   more. The single-select version showed one area only; the empty state
   ("No areas loaded yet") is kept for the genuinely empty case. */

import { useEffect, useState } from "react";
import { ASK_AREAS_EVENT } from "./AskAudience";

export const MAX_AREAS = 5;

export function AreaMultiSelect({
  options,
  defaultSelected,
  disabled,
}: {
  options: Array<{ id: string; name: string }>;
  /** PM 2026-12-30: SEVERAL, not one. A refused question comes back to
   *  this screen and every area the person picked must still be picked -
   *  re-selecting four of them by hand to fix a typo is not a thing to
   *  ask of someone. A single id is still accepted, for the callers that
   *  pass one. */
  defaultSelected?: string | string[];
  disabled?: boolean;
}) {
  const [picked, setPicked] = useState<string[]>(
    (Array.isArray(defaultSelected) ? defaultSelected : defaultSelected ? [defaultSelected] : [])
      .filter((id) => options.some((o) => o.id === id))
      .slice(0, MAX_AREAS),
  );

  /* WHO IS BEING ASKED, announced to the rest of the screen.
     PM 2026-12-30: the loader and the subtext named an area the person had
     not chosen, because the selection lives HERE - in a <select multiple>
     they are still editing - and a server-rendered sentence cannot see it.
     Same idiom as the plan screen's filter and progress events. */
  useEffect(() => {
    const names = picked
      .map((id) => options.find((o) => o.id === id)?.name)
      .filter((n): n is string => !!n);
    window.dispatchEvent(new CustomEvent(ASK_AREAS_EVENT, { detail: { names } }));
  }, [picked, options]);

  if (options.length === 0) {
    return (
      <select name="areaId" className="select" disabled>
        <option value="">No areas loaded yet</option>
      </select>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <select
        name="areaId"
        className="select"
        multiple
        disabled={disabled}
        value={picked}
        aria-label="Where should Ally look? (up to 5 areas)"
        style={{ minHeight: 110 }}
        onChange={(e) => {
          const next = Array.from(e.target.selectedOptions).map((o) => o.value);
          /* The cap: anything past 5 is dropped, and the counter says so. */
          setPicked(next.slice(0, MAX_AREAS));
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
      <span className="muted" style={{ fontSize: 12 }}>
        {picked.length === 0
          ? `Pick up to ${MAX_AREAS} areas`
          : `${picked.length} of ${MAX_AREAS} picked`}
        {picked.length >= MAX_AREAS && " - maximum reached"}
      </span>
    </div>
  );
}
