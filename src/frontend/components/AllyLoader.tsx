/* The loading screen, exactly like the PM's attached Loader UI
   (PM 2026-12-26): white-ish #fbfafb full screen, the "ally" wordmark
   whose "ll" is two rounded bars - pink #e8557f (56px) and orange
   #e59a00 (48px) - that bounce (translateY -10px, 1.2s ease-in-out
   infinite, the second delayed .2s), then "Just a moment" and
   "Ally is getting things ready for you.". The bounce keyframes live in
   globals.css (.ally-loader-bar); prefers-reduced-motion stills them. */
export function AllyLoader({
  heading = "Just a moment",
  sub = "Ally is getting things ready for you.",
  minHeight = "100vh",
}: {
  heading?: string;
  sub?: string;
  /** Inside the tab shell the nav stays rendered, so the loader fills the
      content area instead of the whole viewport. */
  minHeight?: string;
}) {
  return (
    <main
      className="ally-loader"
      style={{ minHeight }}
      role="status"
      aria-label="Ally is loading"
    >
      <div className="ally-loader-logo" role="img" aria-label="Ally">
        <span aria-hidden="true">a</span>
        <span className="ally-loader-bar" style={{ height: 56, background: "#e8557f" }} />
        <span
          className="ally-loader-bar ally-loader-bar-2"
          style={{ height: 48, background: "#e59a00" }}
        />
        <span aria-hidden="true">y</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h1 className="ally-loader-h">{heading}</h1>
        <p className="ally-loader-p">{sub}</p>
      </div>
    </main>
  );
}
