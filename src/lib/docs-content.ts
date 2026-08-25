import { chapters, COMPLETE_BIBLE_FILE } from "./docs-catalog";

const rawModules = import.meta.glob("../../docs/*.md", {
  query: "?raw",
  eager: true,
  import: "default",
}) as Record<string, string>;

function byFilename(name: string): string {
  const entry = Object.entries(rawModules).find(([path]) =>
    path.endsWith(`/${name}`),
  );
  return entry?.[1] ?? "";
}

export function getChapterMarkdown(file: string): string {
  return byFilename(file);
}

export function getCompleteBible(): string {
  const bundled = byFilename(COMPLETE_BIBLE_FILE);
  if (bundled.trim()) return bundled;
  return chapters
    .map((c) => getChapterMarkdown(c.file).trim())
    .filter(Boolean)
    .join("\n\n\n---\n\n\n");
}

export function searchChapters(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return chapters
    .map((chapter) => {
      const body = getChapterMarkdown(chapter.file).toLowerCase();
      const inTitle = chapter.title.toLowerCase().includes(q);
      const inBlurb = chapter.blurb.toLowerCase().includes(q);
      const idx = body.indexOf(q);
      if (!inTitle && !inBlurb && idx < 0) return null;
      let snippet = chapter.blurb;
      if (idx >= 0) {
        const start = Math.max(0, idx - 80);
        const end = Math.min(body.length, idx + q.length + 120);
        snippet = (start > 0 ? "…" : "") + body.slice(start, end).replace(/\n/g, " ") + (end < body.length ? "…" : "");
      }
      return { chapter, snippet, rank: inTitle ? 0 : inBlurb ? 1 : 2 };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.rank - b.rank);
}

export function headingToc(markdown: string): { id: string; text: string; level: number }[] {
  const lines = markdown.split("\n");
  const toc: { id: string; text: string; level: number }[] = [];
  for (const line of lines) {
    const m = /^(#{2,3})\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = m[2].replace(/[`*_]/g, "").trim();
    const id = slugify(text);
    toc.push({ id, text, level: m[1].length });
  }
  return toc;
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
