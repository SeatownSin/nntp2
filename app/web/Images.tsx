/** Choosing images for a post. They stay in the page until the post is sent. */
import { useEffect, useRef, useState } from "react";
import { IMAGE_TYPES, imageKind, MAX_IMAGE_BYTES, sizeText } from "../../src/image.ts";

export interface ChosenImage {
  readonly id: number;
  readonly file: Blob;
  /** What it shows, for someone who cannot see it. */
  readonly alt: string;
  /** Why it cannot be posted as it is. */
  readonly problem?: "too large" | "not an image";
}

let lastId = 0;

/** The file as an image to post, with what is wrong with it. Its first bytes say what it is, whatever it is called. */
export async function choose(file: Blob): Promise<ChosenImage> {
  const kind = imageKind(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  const problem = kind === undefined ? "not an image" : file.size > MAX_IMAGE_BYTES ? "too large" : undefined;
  return { id: ++lastId, file, alt: "", ...(problem === undefined ? {} : { problem }) };
}

/** A button that asks for an image file. */
export function AddImage({ onAdd }: { onAdd: (image: ChosenImage) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="secondary" onClick={() => input.current?.click()}>
        Add image
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={Object.values(IMAGE_TYPES).join(",")}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // So that choosing the same file again is a change.
          const clear = e.target;
          if (file)
            void choose(file)
              .then(onAdd)
              .finally(() => (clear.value = ""));
        }}
      />
    </>
  );
}

/** Shows a file that is only in the page, through an address that lasts as long as this does. */
function Preview({ file }: { file: Blob }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    img.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={img} alt="" />;
}

/** One chosen image, with a box for its description. */
export function Chosen(props: { image: ChosenImage; onChange: (image: ChosenImage) => void; onRemove: () => void }) {
  const { image, onChange, onRemove } = props;
  const [failed, setFailed] = useState(false);
  const makeSmaller = () =>
    shrink(image.file).then(
      (file) => onChange({ id: image.id, file, alt: image.alt }),
      () => setFailed(true),
    );
  return (
    <div className="chosen" data-testid="chosen-image">
      {image.problem !== "not an image" && <Preview file={image.file} />}
      <div>
        <input
          aria-label="Description of the image"
          value={image.alt}
          onChange={(e) => onChange({ ...image, alt: e.target.value })}
          placeholder="Describe the image, for someone who cannot see it"
        />
        {image.problem === "not an image" && (
          <p className="warning small">That is not a JPEG, PNG, GIF or WebP image.</p>
        )}
        {image.problem === "too large" && (
          <p className="warning small">
            This image is {sizeText(image.file.size)}, and the most is {sizeText(MAX_IMAGE_BYTES)}. Made smaller, it
            loses detail, transparency and any animation.
          </p>
        )}
        {failed && <p className="error">This browser could not make it smaller.</p>}
        <div className="row">
          {image.problem === "too large" && (
            <button type="button" className="small" onClick={() => void makeSmaller()}>
              Make it smaller
            </button>
          )}
          <button type="button" className="link small" onClick={onRemove}>
            Remove image
          </button>
        </div>
      </div>
    </div>
  );
}

/** Draws the image again as a JPEG, upright, small enough to post. */
async function shrink(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file);
  let scale = Math.min(1, 2560 / Math.max(picture.width, picture.height));
  for (; scale > 0.01; scale *= 0.75) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const draw = canvas.getContext("2d")!;
    // A JPEG has no transparency. Without this, clear parts turn black.
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const made = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (made !== null && made.size <= MAX_IMAGE_BYTES) return made;
  }
  throw new Error("could not make the image smaller");
}

/** The bytes of a file in base64, as the API takes them. */
export function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // A data URL: the base64 is after its comma.
    reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("could not read the image"));
    reader.readAsDataURL(file);
  });
}
