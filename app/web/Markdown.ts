/**
 * Shows Markdown that someone else wrote. It becomes React elements, never
 * an HTML string, and HTML in the text is shown as text. See "The front end"
 * in the app skill.
 *
 * A plain `.ts` file with no JSX, so the tests can load it in Node.
 */
import { Component, createElement as h, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

/** Longer text is shown as it is written: parsing it could freeze the page. */
const MAX_LENGTH = 50_000;

/**
 * The address to link to, or "" for none. Only whole web and mail addresses:
 * a relative one would point into this app, and `javascript:` would run.
 */
export function safeUrl(url: string): string {
  try {
    const { protocol, href } = new URL(url);
    return ["https:", "http:", "mailto:"].includes(protocol) ? href : "";
  } catch {
    return "";
  }
}

function link(url: string | undefined, children: ReactNode): ReactNode {
  if (!url) return h("span", null, children);
  // No opener and no referrer: the page it opens learns nothing about this one.
  return h("a", { href: url, title: url, target: "_blank", rel: "noopener noreferrer nofollow" }, children);
}

/** A heading in a post is smaller than the post's own title. */
const heading = ({ children }: { children?: ReactNode }) => h("h4", null, children);

const components: Components = {
  a: ({ href, children }) => link(href, children),
  // Loading an image tells the site it is on who is reading, and when.
  img: ({ src, alt }) => link(typeof src === "string" ? src : undefined, `[image: ${alt || "no description"}]`),
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  h5: heading,
  h6: heading,
};

const plain = (text: string) => h("p", { className: "text" }, text);

/** Shows the text as it is written if rendering it fails, so one post cannot break the page. */
class Fallback extends Component<{ text: string; children?: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? plain(this.props.text) : this.props.children;
  }
}

export function Markdown({ text }: { text: string }): ReactNode {
  if (text.length > MAX_LENGTH) return plain(text);
  const rendered = h(ReactMarkdown, { remarkPlugins: [remarkGfm, remarkBreaks], components, urlTransform: safeUrl, children: text });
  // The key gives an edited post a fresh start after a failure.
  return h(Fallback, { key: text, text }, h("div", { className: "markdown" }, rendered));
}
