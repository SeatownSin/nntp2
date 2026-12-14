import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render as draw, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { imageMarkdown } from "../../src/image.ts";
import { Markdown, safeUrl } from "./Markdown.ts";
import { isQuick, SHORT } from "./quick.ts";

vi.mock("./quick.ts", { spy: true });

const render = (text: string, item: { author?: string; files?: string[] } = {}) =>
  renderToStaticMarkup(createElement(Markdown, { text, ...item }));

test("Markdown is rendered, and a single line break is kept", () => {
  expect(render("**bold** and *soft* and `code`")).toMatch(
    /<strong>bold<\/strong> and <em>soft<\/em> and <code>code<\/code>/,
  );
  expect(render("- one\n- two")).toMatch(/<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/);
  expect(render("one\ntwo")).toMatch(/one<br\/>\s*two/);
  expect(render("# Big"), "smaller than the post's title").toMatch(/<h4>Big<\/h4>/);
  expect(render("| a |\n|---|\n| b |")).toMatch(/<table>.*<td>b<\/td>/s);
  expect(render("```\nif (a < b)\n```")).toMatch(/<pre><code>if \(a &lt; b\)/);
});

test("HTML in a post is text, never HTML", () => {
  for (const html of [
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "a <b onclick=x>b</b>",
    "<iframe src=//x></iframe>",
    "<style>*{}</style>",
  ]) {
    const out = render(html);
    expect(out, html).not.toMatch(/<(script|img|b|iframe|style)\b/);
    expect(out, html).toMatch(/&lt;/);
  }
});

test("only whole web and mail addresses become links", () => {
  expect(render("[x](https://a.example/b)")).toMatch(
    /<a href="https:\/\/a\.example\/b"[^>]*rel="noopener noreferrer nofollow"/,
  );
  expect(render("see https://a.example")).toMatch(/<a href="https:\/\/a\.example\/"/);
  expect(safeUrl("mailto:a@b.example")).toBe("mailto:a@b.example");
  for (const bad of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " java\nscript:alert(1)",
    "data:text/html,x",
    "file:///etc/passwd",
    "/api/identity/show",
    "//a.example",
    "#x",
    "vbscript:x",
  ]) {
    expect(safeUrl(bad), bad).toBe("");
  }
  expect(render("[x](javascript:alert(1)) [y](/api/identity/show) [z](&#106;avascript:alert(1))")).not.toMatch(/<a\b/);
});

test("an image is a link to it, and is not loaded", () => {
  const out = render("![a cat](https://a.example/cat.png)");
  expect(out).not.toMatch(/<img/);
  expect(out).toMatch(/<a href="https:\/\/a\.example\/cat\.png"[^>]*>\[image: a cat\]<\/a>/);
  expect(render("![x](data:image/svg+xml,y)")).not.toMatch(/<a\b|<img/);
});

test("a long text is shown as it is written until it is found to be quick, and for good when it is not", async () => {
  const long = (word: string) => `*${word}* `.repeat(SHORT);
  const answer = Promise.withResolvers<boolean>();
  vi.mocked(isQuick).mockReturnValueOnce(answer.promise);
  const { container, rerender } = draw(createElement(Markdown, { text: long("a") }));
  expect(isQuick).toHaveBeenCalledExactlyOnceWith(long("a"));
  expect(container.querySelector("em")).toBeNull();
  expect(container.textContent).toBe(long("a"));
  answer.resolve(true);
  await waitFor(() => expect(container.querySelector("em")).not.toBeNull());

  const slow = Promise.resolve(false);
  vi.mocked(isQuick).mockReturnValueOnce(slow);
  rerender(createElement(Markdown, { text: long("b") }));
  expect(container.querySelector("em"), "the answer for one text is not taken for another").toBeNull();
  await slow;
  expect(container.textContent).toBe(long("b"));
});

test("a short text is formatted at once, and one that is too long never is", async () => {
  const { container, rerender } = draw(createElement(Markdown, { text: "*a*" }));
  expect(container.querySelector("em")).not.toBeNull();
  expect(isQuick).not.toHaveBeenCalled();
  const quick = Promise.resolve(true);
  vi.mocked(isQuick).mockReturnValueOnce(quick);
  rerender(createElement(Markdown, { text: "*a* ".repeat(20_000) }));
  await quick;
  expect(container.querySelector("em")).toBeNull();
});

test("an image is loaded only from this app, and only when the item names its file", () => {
  const author = "a".repeat(64);
  const name = `${"b".repeat(64)}.png`;
  const other = `${"c".repeat(64)}.png`;
  const item = { author, files: [name] };
  expect(render(`![a cat](files/${name})`, item)).toMatch(
    new RegExp(`<img src="/api/file/get/${author}/${name}" alt="a cat"`),
  );

  for (const url of [
    `files/${other}`,
    `/api/file/get/${author}/${name}`,
    `files/../${name}`,
    `https://a.example/files/${name}`,
    `//a.example/${name}`,
    "data:image/png,x",
  ]) {
    const out = render(`![a cat](${url})`, item);
    expect(out, url).not.toMatch(/<img/);
    expect(out, url).toMatch(/\[image: a cat\]/);
  }
  expect(render(`![a cat](files/${name})`), "an item that names no file").not.toMatch(/<img/);
  expect(render(`[a cat](files/${name})`, item), "a link is not an image").not.toMatch(/<img|<a\b/);
});

test("a description shows as it was typed", () => {
  const name = `${"b".repeat(64)}.png`;
  const alt = "Phil's *big* [cat](https://a.example) <b> & `dog` \\ _x_ ~~y~~";
  const out = render(imageMarkdown(name, alt));
  const shown = out
    .replace(/<[^>]*>/g, "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
  expect(shown.trim()).toBe(`[image: ${alt}]`);
});
