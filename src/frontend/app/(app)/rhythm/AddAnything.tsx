"use client";

/* A slot that is not a place (item 18).

   A rhythm is what you do every week, and not all of it is somewhere you go:
   "Call mom" on a Sunday evening is exactly the kind of thing that makes a
   week feel like yours. The store already allowed a slot with no place; there
   was simply no way to make one. */

import { useState } from "react";
import { addSlotAction } from "@/lib/actions";
import { SavingNote } from "@/components/SavingNote";
import { SlotFields } from "./SlotFields";
import type { SlotWindow } from "@/lib/rules";

export function AddAnything({ existing, busy }: {
  existing: SlotWindow[];
  /** Calendar blocks, when the person has let Ally see them. */
  busy?: SlotWindow[];
}) {
  const [open, setOpen] = useState(false);
  /* PM 2026-12-07: "Text is bad. It cold be sophestocated as - add another
     to rythm or something similar." "Add anything to your rhythm" was
     written when this was the only way to add a slot that was not a place,
     so it had to announce that; now it is the main way in and reads like a
     disclaimer. It also cannot say "another" to someone with none. */
  /* PM 2026-12-20: "Add to your rythm" -> "Add to Rythm", which also
     matches the second label beside it and the "+ Add to rhythm" on a
     curation card. */
  /* PM 2026-12-26: the button is simply "Add" ("Add more" when slots exist). */
  const label = existing.length === 0 ? "Add" : "Add more";

  if (!open) {
    return (
      <button
        type="button"
        className="btn2"
        onClick={() => setOpen(true)}
        style={{ alignSelf: "flex-start", minHeight: 44, background: "var(--ink)", color: "var(--surface)", borderColor: "var(--ink)" }}
      >
        {label}
      </button>
    );
  }

  /* PM 2026-12-26: once the slot is added, the open "Add more" panel must
     collapse to just the button again - only the new slot card stays below. */
  const submit = async (fd: FormData) => {
    await addSlotAction(fd);
    setOpen(false);
  };

  return (
    <form action={submit} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* PM 2026-12-29: "when he clicks Add, we should show the same loader
          ... row 1 ally, row 2 please wait, rhythm is getting saved. Then
          the user will not be clueless thinking that there's a bug."

          The panel stayed open and perfectly still for the whole round trip
          - the action hydrates, writes, awaits the mirror drain, then
          revalidates and the re-render hydrates again. Several seconds of
          nothing, after a tap on a button labelled Add.

          Inside the form on purpose: useFormStatus only reports a pending
          action to a component rendered within it, and `submit` is an async
          function action, so this covers the whole await - right up to the
          moment the panel closes and the new card appears. */}
      <SavingNote heading="Please wait, your rhythm is getting saved." sub={null} />
      <div className="row">
        <strong className="h2" style={{ fontSize: 15 }}>{label}</strong>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          style={{ border: "none", background: "none", fontSize: 18, minHeight: 44, minWidth: 44, cursor: "pointer", color: "var(--ink-muted)" }}
        >
          ×
        </button>
      </div>

      <label className="field">
        What is it?
        <input name="title" className="input" placeholder="Call mom" required />
        <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
          It does not have to be a place. A call, a walk, a class.
        </span>
      </label>

      <SlotFields existing={existing} busy={busy} weekday={0} startTime="19:00" endTime="19:30" />

      {/* PM 2026-12-07: "While adding to rythm - cancel and add". The only
          way out of this form was the × in its corner; the other add form
          on this screen has had Cancel beside Add all along, so the two
          disagreed about how to leave. */}
      <div style={{ display: "flex", gap: 8 }}>
        {/* PM 2026-12-26: Cancel is the BLACK button, the white one is the
            submit ("Add") - same black-left/white-right pairing as Settings. */}
        <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setOpen(false)}>
          Cancel
        </button>
        {/* PM 2026-12-08: same wording as the arrival-from-curation form,
            so the two ways in agree on what the submit does: it adds the
            slot to the rhythm, not to the calendar. */}
        <button type="submit" className="btn2" style={{ flex: 1.4 }}>Add</button>
      </div>

      <span className="muted" style={{ fontSize: 12 }}>
        You get a reminder before it. Nothing is written to your calendar unless you ask, each time.
      </span>
    </form>
  );
}
