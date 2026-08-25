import { Link } from "@tanstack/react-router";
import { chapters, sections } from "@/lib/docs-catalog";
import { cn } from "@/lib/cn";

export function ChapterNav({
  activeSlug,
  onNavigate,
}: {
  activeSlug?: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Chapters" className="pb-10">
      {sections.map((section) => (
        <div key={section} className="mb-6">
          <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
            {section}
          </p>
          <ul className="flex flex-col gap-0.5">
            {chapters
              .filter((c) => c.section === section)
              .map((c) => {
                const active = c.slug === activeSlug;
                return (
                  <li key={c.slug}>
                    <Link
                      to="/docs/$slug"
                      params={{ slug: c.slug }}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-baseline gap-2.5 rounded-md px-2 py-2 text-[13.5px] leading-snug",
                        "transition-[background-color,color] duration-150 ease-out",
                        active
                          ? "bg-bg-subtle text-fg"
                          : "text-fg-muted hover:bg-bg-subtle/70 hover:text-fg",
                      )}
                    >
                      <span className="w-5 shrink-0 font-mono text-[11px] text-fg-subtle tabular-nums">
                        {c.number}
                      </span>
                      <span>{c.title}</span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
