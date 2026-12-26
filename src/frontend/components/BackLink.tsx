"use client";

/* PM 2026-12-26: "← Back" instead of "← Home" - goes to the JUST PREVIOUS
   screen (browser history), falling back to Home when there is no history
   (a fresh tab opened directly on this URL). */

import { useRouter } from "next/navigation";

export function BackLink({ fallback = "/home", label = "← Back" }: { fallback?: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="back"
      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit" }}
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) router.back();
        else router.push(fallback);
      }}
    >
      {label}
    </button>
  );
}
