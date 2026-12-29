"use client";

/* PM 2026-12-29, reported twice on two screens: "When the user types
   anything in the 'Find Company' textbox or speaks anything, the error
   message displayed previously... should disappear" and "When the user
   starts retyping the question after the error message appears, then the
   error message should disappear the moment user starts retyping."

   Both notices are rendered by a SERVER page from ?error= in the URL, so
   they live until the URL changes - which it does not do while somebody is
   typing their next attempt. A refusal is about the text that WAS sent;
   the moment it is replaced it is answering a question that no longer
   exists.

   TWO WAYS A BOX CAN CHANGE, and a listener for one alone fixes half the
   report:

   1. A plain uncontrolled field - /ask's textarea - fires a native input
      event, and that is all it takes.
   2. Find Company's box is React state and its MIC writes straight to
      that state, so a speech transcript fires no DOM event whatever. That
      form announces the change itself (FORM_INPUT_EVENT).

   Only the first change matters, so the listeners drop themselves. */

import { useEffect, useState } from "react";

export const FORM_INPUT_EVENT = "ally:form-input";

export function ClearOnInput({ children }: { children: React.ReactNode }) {
  const [cleared, setCleared] = useState(false);
  useEffect(() => {
    if (cleared) return;
    const onAnnounced = () => setCleared(true);
    /* Capture, because a form may stop the event bubbling. Only a real
       field counts: a click on a checkbox is not a rewritten question. */
    const onNative = (e: Event) => {
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") setCleared(true);
    };
    window.addEventListener(FORM_INPUT_EVENT, onAnnounced);
    document.addEventListener("input", onNative, true);
    return () => {
      window.removeEventListener(FORM_INPUT_EVENT, onAnnounced);
      document.removeEventListener("input", onNative, true);
    };
  }, [cleared]);
  if (cleared) return null;
  return <>{children}</>;
}
