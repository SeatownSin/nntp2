/**
 * Which page is open. It is in the address after the `#`, so a page is a
 * plain link, and the browser's back button and reload keep to it.
 */
import { useSyncExternalStore } from "react";

export type Page = "feed" | "profile";

/** The address of each page, for `href`. */
export const PAGES: Readonly<Record<Page, string>> = { feed: "#/", profile: "#/profile" };

export function usePage(): Page {
  const hash = useSyncExternalStore(
    (changed) => {
      window.addEventListener("hashchange", changed);
      return () => window.removeEventListener("hashchange", changed);
    },
    () => location.hash,
  );
  return hash === PAGES.profile ? "profile" : "feed";
}
