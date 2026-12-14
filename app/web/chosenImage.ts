/** An image chosen for a post: what is wrong with it, making it smaller, and its bytes. */
import { imageKind, MAX_IMAGE_BYTES } from "../../src/image.ts";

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

/** Draws the image again as a JPEG, upright, small enough to post. */
export async function shrink(file: Blob): Promise<Blob> {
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
