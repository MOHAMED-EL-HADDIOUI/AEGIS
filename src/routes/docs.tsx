import { useState } from "react";
import { createFileRoute, Outlet, useParams } from "@tanstack/react-router";
import { ChapterNav } from "@/components/chapter-nav";
import { SearchDialog } from "@/components/search-dialog";
import { SiteHeader } from "@/components/site-header";

export const Route = createFileRoute("/docs")({
  component: DocsLayout,
});

function DocsLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const params = useParams({ strict: false }) as { slug?: string };

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <SiteHeader
        onMenu={() => setMenuOpen(true)}
        onSearch={() => setSearchOpen(true)}
        solid
      />
      <div className="mx-auto flex max-w-7xl">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 overflow-y-auto border-r border-border px-3 py-6 lg:block">
          <ChapterNav activeSlug={params.slug} />
        </aside>
        <main id="main" className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-bg/70"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[min(20rem,88vw)] overflow-y-auto bg-bg-elevated px-3 py-4 shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-fg)_12%,transparent)]">
            <p className="mb-3 px-2 text-xs uppercase tracking-[0.14em] text-fg-subtle">
              Chapters
            </p>
            <ChapterNav
              activeSlug={params.slug}
              onNavigate={() => setMenuOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
