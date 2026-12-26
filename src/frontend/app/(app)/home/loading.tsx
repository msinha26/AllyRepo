/* PM 2026-12-24: landing on Home right after onboarding shows this while
   the curation rails build. A named main line plus a sub line, in the same
   body font as every other screen, so the wait reads as Ally working on
   the person's picks - not a blank screen. */
export default function HomeLoading() {
  return (
    <div
      className="wrap mid"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "60vh",
        textAlign: "center",
        gap: 8,
        fontFamily: "var(--font-body)",
      }}
      role="status"
      aria-label="Ally is finding picks for you"
    >
      <strong style={{ fontSize: 20, lineHeight: 1.35, fontFamily: "var(--font-body)" }}>
        Give us a moment. Ally is finding picks for you.
      </strong>
      <span className="muted" style={{ fontSize: 14, lineHeight: 1.5, fontFamily: "var(--font-body)" }}>
        We’re putting together your personalised curation from what you told us.
      </span>
    </div>
  );
}
