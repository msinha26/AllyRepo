"use client";

/* PM 2026-12-29: "When the user types anything in the 'Find Company'
   textbox or speaks anything, the error message displayed previously for a
   previous text entry... should disappear from the screen."

   The notices are rendered by the SERVER page from ?error= in the URL, so
   they live until the URL changes - which it does not do while somebody is
   typing their next attempt. The person is left reading a refusal of
   something they have already replaced.

   The form announces the change rather than this component sniffing the
   DOM for it: the box is React state, and the mic writes to that state
   directly, so a speech transcript fires no input event at all. A listener
   watching the DOM would have cleared on typing and not on speech - which
   is half the report.

   Only the first change matters, so the listener drops itself. */

import { useEffect, useState } from "react";

export const COMPANY_INPUT_EVENT = "ally:company-input";

export function ClearOnInput({ children }: { children: React.ReactNode }) {
  const [cleared, setCleared] = useState(false);
  useEffect(() => {
    if (cleared) return;
    const onInput = () => setCleared(true);
    window.addEventListener(COMPANY_INPUT_EVENT, onInput);
    return () => window.removeEventListener(COMPANY_INPUT_EVENT, onInput);
  }, [cleared]);
  if (cleared) return null;
  return <>{children}</>;
}
