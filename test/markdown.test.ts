import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown, safeUrl } from "../app/web/Markdown.ts";
import { imageMarkdown } from "../src/image.ts";

const render = (text: string, item: { author?: string; files?: string[] } = {}) =>
  renderToStaticMarkup(createElement(Markdown, { text, ...item }));

test("Markdown is rendered, and a single line break is kept", () => {
  assert.match(
    render("**bold** and *soft* and `code`"),
    /<strong>bold<\/strong> and <em>soft<\/em> and <code>code<\/code>/,
  );
  assert.match(render("- one\n- two"), /<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/);
  assert.match(render("one\ntwo"), /one<br\/>\s*two/);
  assert.match(render("# Big"), /<h4>Big<\/h4>/, "smaller than the post's title");
  assert.match(render("| a |\n|---|\n| b |"), /<table>.*<td>b<\/td>/s);
  assert.match(render("```\nif (a < b)\n```"), /<pre><code>if \(a &lt; b\)/);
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
    assert.doesNotMatch(out, /<(script|img|b|iframe|style)\b/, html);
    assert.match(out, /&lt;/, html);
  }
});

test("only whole web and mail addresses become links", () => {
  assert.match(
    render("[x](https://a.example/b)"),
    /<a href="https:\/\/a\.example\/b"[^>]*rel="noopener noreferrer nofollow"/,
  );
  assert.match(render("see https://a.example"), /<a href="https:\/\/a\.example\/"/);
  assert.equal(safeUrl("mailto:a@b.example"), "mailto:a@b.example");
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
    assert.equal(safeUrl(bad), "", bad);
  }
  assert.doesNotMatch(render("[x](javascript:alert(1)) [y](/api/identity/show) [z](&#106;avascript:alert(1))"), /<a\b/);
});

test("an image is a link to it, and is not loaded", () => {
  const out = render("![a cat](https://a.example/cat.png)");
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /<a href="https:\/\/a\.example\/cat\.png"[^>]*>\[image: a cat\]<\/a>/);
  assert.doesNotMatch(render("![x](data:image/svg+xml,y)"), /<a\b|<img/);
});

test("very long text is shown as it is written", () => {
  assert.equal(render("*a* ".repeat(20_000)).includes("<em>"), false);
});

test("an image is loaded only from this app, and only when the item names its file", () => {
  const author = "a".repeat(64);
  const name = `${"b".repeat(64)}.png`;
  const other = `${"c".repeat(64)}.png`;
  const item = { author, files: [name] };
  assert.match(
    render(`![a cat](files/${name})`, item),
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
    assert.doesNotMatch(out, /<img/, url);
    assert.match(out, /\[image: a cat\]/, url);
  }
  assert.doesNotMatch(render(`![a cat](files/${name})`), /<img/, "an item that names no file");
  assert.doesNotMatch(render(`[a cat](files/${name})`, item), /<img|<a\b/, "a link is not an image");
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
  assert.equal(shown.trim(), `[image: ${alt}]`);
});
