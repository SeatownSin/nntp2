import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { MAX_IMAGE_BYTES } from "../../src/image.ts";
import { AddImage, choose, Chosen, type ChosenImage, toBase64 } from "./Images.tsx";
import { show } from "./testing.tsx";

vi.mock("./api.ts");
afterEach(() => void vi.unstubAllGlobals());

/** A file that starts as a JPEG does, and is `size` bytes long. */
const jpeg = (size = 10) => {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff]);
  return new File([bytes], "photo.jpg", { type: "image/jpeg" });
};

describe("choosing", () => {
  test("an image that can be posted has no problem and no description yet", async () => {
    const file = jpeg();
    const image = await choose(file);
    expect(image).toEqual({ id: image.id, file, alt: "" });
    expect((await choose(file)).id, "the same file again is another image").not.toBe(image.id);
  });

  test("what a file is comes from its bytes, not its name", async () => {
    const text = new File(["not a picture"], "photo.jpg", { type: "image/jpeg" });
    expect((await choose(text)).problem).toBe("not an image");
    expect((await choose(new Blob([]))).problem).toBe("not an image");
  });

  test("an image may be as large as the limit and no larger", async () => {
    expect((await choose(jpeg(MAX_IMAGE_BYTES))).problem).toBeUndefined();
    expect((await choose(jpeg(MAX_IMAGE_BYTES + 1))).problem).toBe("too large");
  });

  test('"Add image" hands over the file chosen, and the same one again', async () => {
    const onAdd = vi.fn<(image: ChosenImage) => void>();
    const { user, container } = show(<AddImage onAdd={onAdd} />);
    expect(screen.getByRole("button", { name: "Add image" })).toBeDefined();
    // The button opens the browser's own chooser, which hands the file to this input.
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = jpeg();
    for (const times of [1, 2]) {
      await user.upload(input, file);
      await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(times));
      await waitFor(() => expect(input.value).toBe(""));
    }
    expect(onAdd.mock.lastCall![0].file).toBe(file);
  });
});

test("the bytes of a file in base64", async () => {
  expect(await toBase64(new Blob([new Uint8Array([0, 255, 128])]))).toBe("AP+A");
  expect(await toBase64(new Blob([]))).toBe("");
});

describe("a chosen image", () => {
  const draw = (image: ChosenImage) => {
    const onChange = vi.fn<(image: ChosenImage) => void>();
    const onRemove = vi.fn();
    return { ...show(<Chosen image={image} onChange={onChange} onRemove={onRemove} />), onChange, onRemove };
  };

  test("shows the file, and takes a description or is removed", async () => {
    const image = { id: 1, file: jpeg(), alt: "A ca" };
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const { user, container, unmount, onChange, onRemove } = draw(image);
    const address = container.querySelector("img")!.src;
    expect(address).toMatch(/^blob:/);
    await user.type(screen.getByRole("textbox", { name: "Description of the image" }), "t");
    expect(onChange).toHaveBeenCalledWith({ ...image, alt: "A cat" });
    await user.click(screen.getByRole("button", { name: "Remove image" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Make it smaller" })).toBeNull();
    expect(revoke).not.toHaveBeenCalledWith(address);
    unmount();
    expect(revoke, "the address lasts as long as the image is shown").toHaveBeenCalledWith(address);
  });

  test("that is not an image says so, and is not shown", () => {
    const { container } = draw({ id: 1, file: new Blob(["x"]), alt: "", problem: "not an image" });
    expect(screen.getByText("That is not a JPEG, PNG, GIF or WebP image.")).toBeDefined();
    expect(container.querySelector("img")).toBeNull();
  });

  const large = { id: 7, file: jpeg(MAX_IMAGE_BYTES + 1), alt: "A view", problem: "too large" } as const;

  test("that is too large is made smaller until it fits, and keeps its description", async () => {
    // jsdom cannot draw. This stands in for a picture that fits once it is under 2000 wide.
    const widths: number[] = [];
    vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 5120, height: 2560 }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: () => undefined,
      drawImage: () => undefined,
    } as unknown as RenderingContext);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done) {
      widths.push(this.width);
      expect(this.height).toBe(this.width / 2);
      done(jpeg(this.width < 2000 ? 100 : MAX_IMAGE_BYTES + 1));
    });

    const { user, onChange } = draw(large);
    expect(screen.getByText(/the most is 5/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Make it smaller" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(widths).toEqual([2560, 1920]);
    const made = onChange.mock.lastCall![0];
    expect(made).toEqual({ id: 7, file: made.file, alt: "A view" });
    expect(made.file.size).toBe(100);
  });

  test("that the browser cannot read stays as it was, and says so", async () => {
    vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("bad picture")));
    const { user, onChange } = draw(large);
    await user.click(screen.getByRole("button", { name: "Make it smaller" }));
    expect(await screen.findByText("This browser could not make it smaller.")).toBeDefined();
    expect(onChange).not.toHaveBeenCalled();
  });
});
