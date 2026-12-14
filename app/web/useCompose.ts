import { useState } from "react";
import type { ChosenImage } from "./chosenImage.ts";
import { useFeedBusy, usePost } from "./queries.ts";

/** The post being written, and sending it. `onPosted` is called once it is saved. */
export function useCompose(onPosted: () => void) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  // Images stay in the page until the post is saved. Nothing is written to me/ for one that is dropped.
  const [images, setImages] = useState<readonly ChosenImage[]>([]);
  const post = usePost();
  const busy = useFeedBusy();
  const empty = text.trim() === "" && images.length === 0;
  return {
    title,
    setTitle,
    text,
    setText,
    images,
    addImage: (image: ChosenImage) => setImages((all) => [...all, image]),
    /** Puts `next` in the place of the image with its id. */
    changeImage: (next: ChosenImage) => setImages((all) => all.map((i) => (i.id === next.id ? next : i))),
    dropImage: (id: number) => setImages((all) => all.filter((i) => i.id !== id)),
    error: post.error,
    canSend: !busy && !empty && images.every((i) => i.problem === undefined),
    send: () =>
      post.mutate(
        { ...(title.trim() === "" ? {} : { title }), text, images },
        {
          onSuccess: () => {
            setTitle("");
            setText("");
            setImages([]);
            onPosted();
          },
        },
      ),
  };
}
