import { useEffect, useRef } from "react";

type WebpackModule = NodeJS.Module & {
  hot?: { status(): string; check(autoApply: true): Promise<unknown[] | null> };
};

/** Recover an open localhost preview whose Fast Refresh connection went stale. */
export function useEvaluationDevUpdates(safeToUpdate: boolean) {
  const ready = useRef(safeToUpdate);
  useEffect(() => { ready.current = safeToUpdate; }, [safeToUpdate]);
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const hot = (module as WebpackModule).hot;
    if (!hot) return;
    // Next can remove the script element once the route chunk has executed.
    const bundle = performance.getEntriesByType("resource").map(entry => entry.name)
      .find(url => url.startsWith(location.origin+"/") && new URL(url).pathname.endsWith("/chunks/app/evaluations/page.js"))
      ?? "/_next/static/chunks/app/evaluations/page.js";
    let previous = "", pending = "", fetching = false, active = true;
    async function check() {
      if (!hot || !active || fetching || document.hidden) return;
      fetching = true;
      try {
        const response = await fetch(bundle,{method:"HEAD",cache:"no-store"});
        const revision = response.ok && response.headers.get("etag");
        if (!active || !revision) return;
        if (!previous) {
          previous = revision;
        } else if (revision !== previous) {
          // Give the normal Next client first chance, then catch up on any
          // missed manifests using the same runtime. React retains its state.
          if (pending === revision && ready.current && hot.status() === "idle") {
            while (active && hot.status() === "idle" && await hot.check(true) !== null) {
              // Each successful update advances Webpack to the next manifest.
            }
            previous = revision;
          }
          pending = revision;
        } else pending = "";
      } catch { /* The dev server may briefly be rebuilding or restarting. */ }
      finally { fetching = false; }
    }
    void check();
    const timer = window.setInterval(check,4000);
    window.addEventListener("focus",check);
    return () => { active=false; window.clearInterval(timer); window.removeEventListener("focus",check); };
  }, []);
}
