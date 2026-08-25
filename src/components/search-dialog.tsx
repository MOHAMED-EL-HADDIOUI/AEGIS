import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { searchChapters } from "@/lib/docs-content";

export function SearchDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQ("");
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const results = useMemo(() => (q.trim().length < 2 ? [] : searchChapters(q)), [q]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        className="absolute inset-0 bg-bg/70"
        aria-label="Close search"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the build bible"
        className="relative w-full max-w-lg rounded-xl bg-bg-elevated p-3 shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-fg)_12%,transparent)]"
      >
        <div className="flex items-center gap-2 rounded-lg bg-bg-subtle px-3">
          <Search className="size-4 text-fg-subtle" strokeWidth={1.75} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search concepts, agents, APIs…"
            className="h-12 w-full bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle"
          />
          <button
            type="button"
            onClick={onClose}
            className="flex size-10 items-center justify-center text-fg-subtle hover:text-fg"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-2 max-h-[50vh] overflow-y-auto">
          {q.trim().length >= 2 && results.length === 0 ? (
            <p className="px-3 py-6 text-sm text-fg-muted">No matches in the bible.</p>
          ) : null}
          {results.map(({ chapter, snippet }) => (
            <button
              key={chapter.slug}
              type="button"
              className="flex w-full flex-col items-start gap-1 rounded-md px-3 py-3 text-left hover:bg-bg-subtle"
              onClick={() => {
                onClose();
                void navigate({ to: "/docs/$slug", params: { slug: chapter.slug } });
              }}
            >
              <span className="text-sm font-medium">
                <span className="mr-2 font-mono text-[11px] text-fg-subtle">{chapter.number}</span>
                {chapter.title}
              </span>
              <span className="line-clamp-2 text-xs text-fg-muted">{snippet}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
