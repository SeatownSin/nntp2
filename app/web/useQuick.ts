import { useEffect, useState } from "react";
import { isQuick, SHORT } from "./quick.ts";

/** Whether `text` can be formatted without freezing the page. False for a long one until it has been tried. */
export function useQuick(text: string): boolean {
  const [tried, setTried] = useState<{ readonly text: string; readonly quick: boolean }>();
  const short = text.length <= SHORT;
  useEffect(() => {
    if (short) return;
    let wanted = true;
    void isQuick(text).then((quick) => {
      if (wanted) setTried({ text, quick });
    });
    return () => {
      wanted = false;
    };
  }, [text, short]);
  return short || (tried?.text === text && tried.quick);
}
