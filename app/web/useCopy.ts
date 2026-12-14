/** Copying text for the user, and whether the browser allowed it. */
import { useState } from "react";

export function useCopy(text: string): { readonly result: "copied" | "failed" | undefined; readonly copy: () => void } {
  // With the text it was about, so that "copied" is never said of a text that has changed since.
  const [last, setLast] = useState<{ text: string; result: "copied" | "failed" }>();
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => setLast({ text, result: "copied" }),
      () => setLast({ text, result: "failed" }),
    );
  };
  return { result: last?.text === text ? last.result : undefined, copy };
}
