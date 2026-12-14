import { useState } from "react";
import { type ChosenImage, shrink } from "./chosenImage.ts";

/** Makes a chosen image small enough to post, and gives `onChange` the new one. Its description stays. */
export function useMakeSmaller(image: ChosenImage, onChange: (image: ChosenImage) => void) {
  const [failed, setFailed] = useState(false);
  const makeSmaller = () =>
    void shrink(image.file).then(
      (file) => onChange({ id: image.id, file, alt: image.alt }),
      () => setFailed(true),
    );
  return { failed, makeSmaller };
}
