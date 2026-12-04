"use client";
/** Renders a Helper's answer: Markdown + tables (GFM) + math (KaTeX) + copyable code. */
import { Image as ImageIcon } from "lucide-react";
import { isValidElement, memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { normalizeMath } from "@/lib/client/text";
import { CopyButton } from "./CopyButton";

/** Plain text of rendered children (code blocks contain plain strings). */
function nodeText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return nodeText(node.props.children);
  return "";
}

function CodeBlock({ children, node: _node, ...props }: React.ComponentProps<"pre"> & { node?: unknown }) {
  return (
    <div className="relative">
      <pre {...props}>{children}</pre>
      <div className="absolute top-2 right-2">
        <CopyButton text={nodeText(children).replace(/\n$/, "")} label="Copy code" small dark />
      </div>
    </div>
  );
}

const components: Components = {
  pre: CodeBlock,
  a: ({ children, node: _node, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  // Images in answers could be anything: show the link instead of loading it.
  img: ({ alt, src }) => (
    <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noopener noreferrer">
      <ImageIcon aria-hidden size={14} className="mr-1 inline -translate-y-px" />{alt || "picture"}
    </a>
  ),
};

export const Markdown = memo(function Markdown({ content }: { content: string }) {
  return (
    <div className="answer">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}
        components={components}
      >
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  );
});
