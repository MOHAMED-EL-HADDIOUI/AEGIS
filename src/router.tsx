import { Link, createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { routeTree } from "./routeTree.gen";

/** Shown for unmatched URLs — routes people back into the two real apps. */
function NotFound() {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6"
    >
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">
        404
      </p>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm leading-relaxed text-fg-muted">
        Nothing lives at this URL. The specification and the working engine are
        one click away.
      </p>
      <div className="flex gap-4 text-sm">
        <Link to="/docs" className="text-accent hover:underline">
          Read the bible →
        </Link>
        <Link to="/cockpit" className="text-accent hover:underline">
          Open the cockpit →
        </Link>
      </div>
    </main>
  );
}

export function getRouter() {
  return createRouter({
    routeTree,
    defaultErrorComponent: AppErrorComponent,
    defaultNotFoundComponent: NotFound,
  });
}
