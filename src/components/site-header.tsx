import { Link } from "@tanstack/react-router";
import { Download, FlaskConical, Menu, Radar, Search } from "lucide-react";
import { COMPLETE_BIBLE_FILE } from "@/lib/docs-catalog";
import { downloadMarkdown, getCompleteBible } from "@/lib/docs-content";
import { cn } from "@/lib/cn";

export function SiteHeader({
  onMenu,
  onSearch,
  solid = false,
}: {
  onMenu?: () => void;
  onSearch?: () => void;
  solid?: boolean;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-border",
        solid ? "bg-bg" : "bg-bg/85 backdrop-blur-md",
      )}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        {onMenu ? (
          <button
            type="button"
            onClick={onMenu}
            className="flex size-11 items-center justify-center rounded-sm text-fg-muted hover:text-fg lg:hidden"
            aria-label="Open chapters"
          >
            <Menu className="size-5" strokeWidth={1.75} />
          </button>
        ) : null}

        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-sm bg-bg-subtle ring-1 ring-border">
            <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
              <path fill="#7A9E9F" d="M7 3h18v15.5L16 29 7 18.5V3z" />
              <circle cx="16" cy="10" r="2.2" fill="#090A0C" />
              <circle cx="11.4" cy="17.2" r="2.2" fill="#090A0C" />
              <circle cx="20.6" cy="17.2" r="2.2" fill="#090A0C" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">AEGIS</span>
          <span className="hidden text-xs text-fg-subtle sm:inline">Build bible</span>
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <Link
            to="/cockpit"
            className="hidden items-center gap-2 rounded-sm px-3 py-2 text-sm text-fg-muted hover:text-fg sm:flex [&.active]:text-accent"
          >
            <Radar className="size-4" strokeWidth={1.75} />
            Cockpit
          </Link>
          <Link
            to="/eval"
            className="hidden items-center gap-2 rounded-sm px-3 py-2 text-sm text-fg-muted hover:text-fg [&.active]:text-accent"
          >
            <FlaskConical className="size-4" strokeWidth={1.75} />
            Eval
          </Link>
          {onSearch ? (
            <button
              type="button"
              onClick={onSearch}
              className="flex size-11 items-center justify-center rounded-sm text-fg-muted hover:text-fg"
              aria-label="Search chapters"
            >
              <Search className="size-4" strokeWidth={1.75} />
            </button>
          ) : (
            <Link
              to="/docs/$slug"
              params={{ slug: "start-here" }}
              className="hidden items-center gap-2 rounded-sm px-3 py-2 text-sm text-fg-muted hover:text-fg sm:flex"
            >
              <Search className="size-4" strokeWidth={1.75} />
              Chapters
            </Link>
          )}
          <button
            type="button"
            onClick={() =>
              downloadMarkdown(COMPLETE_BIBLE_FILE, getCompleteBible())
            }
            className="flex h-11 items-center gap-2 rounded-sm px-3 text-sm text-fg-muted hover:text-fg"
          >
            <Download className="size-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Full .md</span>
          </button>
        </div>
      </div>
    </header>
  );
}
