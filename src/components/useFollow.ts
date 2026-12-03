import { useEffect } from "react";

/** Keep the element matching `selector` scrolled into view (sideways) whenever `dep` changes. */
export function useFollow(selector: string, dep: unknown) {
  useEffect(() => {
    const el = document.querySelector(selector);
    if (el && "scrollIntoView" in el) el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [selector, dep]);
}
