import type { Components } from "react-markdown";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@tanstack/react-router";
import { fileToSlug } from "@/lib/docs-catalog";
import { slugify } from "@/lib/docs-content";

function resolveDocHref(href: string | undefined): string | null {
  if (!href) return null;
  const clean = href.split("#")[0]?.split("?")[0] ?? "";
  const name = clean.replace(/^\.\//, "").replace(/^\//, "");
  if (fileToSlug[name]) return fileToSlug[name];
  const base = name.split("/").pop() ?? "";
  if (fileToSlug[base]) return fileToSlug[base];
  return null;
}

const components: Components = {
  a: ({ href, children }) => {
    const slug = resolveDocHref(href);
    if (slug) {
      return (
        <Link to="/docs/$slug" params={{ slug }}>
          {children}
        </Link>
      );
    }
    if (href?.startsWith("#")) {
      return <a href={href}>{children}</a>;
    }
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  h2: ({ children }) => {
    const text = String(children);
    return <h2 id={slugify(text)}>{children}</h2>;
  },
  h3: ({ children }) => {
    const text = String(children);
    return <h3 id={slugify(text)}>{children}</h3>;
  },
  table: ({ children }) => (
    <div className="md-table-wrap">
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }) => (
    <div className="md-pre-wrap">
      <pre>{children}</pre>
    </div>
  ),
};

export function MarkdownBody({ markdown }: { markdown: string }) {
  return (
    <div className="md-body">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </Markdown>
    </div>
  );
}
