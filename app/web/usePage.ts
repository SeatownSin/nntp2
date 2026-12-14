/**
 * Which page is open. It is in the address after the `#`, so a page is a
 * plain link, and the browser's back button and reload keep to it.
 */
import { useSyncExternalStore } from "react";

export type Page = "feed" | "profile" | "preferences";

/** The address of each page, for `href`. */
export const PAGES: Readonly<Record<Page, string>> = {
  feed: "#/",
  profile: "#/profile",
  preferences: "#/preferences",
};

export function usePage(): Page {
  const hash = useSyncExternalStore(
    (changed) => {
      window.addEventListener("hashchange", changed);
      return () => window.removeEventListener("hashchange", changed);
    },
    () => location.hash,
  );
  // Anything else is the feed.
  return (Object.keys(PAGES) as Page[]).find((page) => PAGES[page] === hash) ?? "feed";
}
