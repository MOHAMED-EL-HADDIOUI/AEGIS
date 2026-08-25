import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Download, List } from "lucide-react";
import { MarkdownBody } from "@/components/markdown-body";
import {
  adjacentChapters,
  chaptersBySlug,
} from "@/lib/docs-catalog";
import {
  downloadMarkdown,
  getChapterMarkdown,
  headingToc,
} from "@/lib/docs-content";

export const Route = createFileRoute("/docs/$slug")({
  component: ChapterPage,
});

function stripLeadingH1(markdown: string) {
  return markdown.replace(/^#\s+[^\n]+\n+/, "");
}

function ChapterPage() {
  const { slug } = Route.useParams();
  const chapter = chaptersBySlug[slug];
  if (!chapter) {
    throw notFound();
  }
  const markdown = stripLeadingH1(getChapterMarkdown(chapter.file));
  const { prev, next } = adjacentChapters(slug);
  const toc = headingToc(markdown).filter((h) => h.level === 2).slice(0, 14);

  return (
    <div className="flex">
      <article className="min-w-0 flex-1 overflow-x-hidden px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-accent">
          {chapter.section} · {chapter.number}
        </p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <h1 className="max-w-2xl text-[clamp(1.6rem,1.2rem+1.4vw,2.15rem)] font-semibold tracking-[-0.03em] leading-tight">
            {chapter.title}
          </h1>
          <button
            type="button"
            onClick={() => downloadMarkdown(chapter.file, markdown)}
            className="inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm text-fg-muted ring-1 ring-border hover:text-fg"
          >
            <Download className="size-4" strokeWidth={1.75} />
            {chapter.file}
          </button>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-fg-muted">{chapter.blurb}</p>

        <div className="mt-8">
          <MarkdownBody markdown={markdown} />
        </div>

        <nav className="mt-14 grid gap-3 border-t border-border pt-6 sm:grid-cols-2">
          {prev ? (
            <Link
              to="/docs/$slug"
              params={{ slug: prev.slug }}
              className="flex items-center gap-3 rounded-xl bg-bg-elevated px-4 py-4 ring-1 ring-border hover:bg-bg-subtle"
            >
              <ArrowLeft className="size-4 shrink-0 text-fg-subtle" />
              <span>
                <span className="block text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
                  Previous
                </span>
                <span className="text-sm font-medium">{prev.title}</span>
              </span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link
              to="/docs/$slug"
              params={{ slug: next.slug }}
              className="flex items-center justify-end gap-3 rounded-xl bg-bg-elevated px-4 py-4 text-right ring-1 ring-border hover:bg-bg-subtle"
            >
              <span>
                <span className="block text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
                  Next
                </span>
                <span className="text-sm font-medium">{next.title}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-fg-subtle" />
            </Link>
          ) : null}
        </nav>
      </article>

      {toc.length > 2 ? (
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-52 shrink-0 overflow-y-auto py-10 pr-6 xl:block">
          <p className="mb-3 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
            <List className="size-3.5" />
            On this page
          </p>
          <ul className="space-y-2">
            {toc.map((h) => (
              <li key={h.id}>
                <a
                  href={`#${h.id}`}
                  className="block text-xs leading-snug text-fg-muted hover:text-fg"
                >
                  {h.text}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </div>
  );
}
