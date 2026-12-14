/** Markdown to React elements, the same way in the page and in the worker that tries a text first. */
import ReactMarkdown, { type Options } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

/** Parses `text` now, and not when React draws what this returns. */
export function parse(text: string, options: Pick<Options, "components" | "urlTransform"> = {}) {
  // The component has no hooks, so it can be called where there is no React.
  return ReactMarkdown({ ...options, remarkPlugins: [remarkGfm, remarkBreaks], children: text });
}
