import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Download, GitBranch, Layers, Radar, Shield } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { chapters, COMPLETE_BIBLE_FILE, sections } from "@/lib/docs-catalog";
import { downloadMarkdown, getCompleteBible } from "@/lib/docs-content";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <SiteHeader />
      <main id="main">
        <section className="relative overflow-hidden border-b border-border">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 20% 20%, color-mix(in oklab, var(--color-accent) 35%, transparent), transparent 42%), radial-gradient(circle at 80% 0%, color-mix(in oklab, var(--color-fg) 8%, transparent), transparent 36%)",
            }}
          />
          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">
              Open-source specification
            </p>
            <h1 className="mt-4 max-w-3xl text-[clamp(2.4rem,6vw,4.4rem)] font-semibold leading-[1.05] tracking-[-0.035em]">
              AEGIS
            </h1>
            <p className="mt-3 max-w-xl text-lg text-fg-muted sm:text-xl">
              The immune system for human knowledge.
            </p>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-fg-muted">
              Complete build bible for an agentic integrity system: claims, knowledge
              graphs, lakehouse pipelines, specialist agents, forensics, eval, cockpit,
              and how every piece connects. Read it here. Download every chapter as
              Markdown.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/cockpit"
                className="inline-flex h-12 items-center gap-2 rounded-md bg-fg px-5 text-sm font-medium text-bg active:scale-[0.96]"
              >
                Launch the cockpit
                <Radar className="size-4" strokeWidth={1.75} />
              </Link>
              <Link
                to="/docs/$slug"
                params={{ slug: "start-here" }}
                className="inline-flex h-12 items-center gap-2 rounded-md px-5 text-sm font-medium text-fg ring-1 ring-border-strong hover:bg-bg-elevated active:scale-[0.96]"
              >
                Start reading
                <ArrowRight className="size-4" strokeWidth={1.75} />
              </Link>
              <button
                type="button"
                onClick={() => downloadMarkdown(COMPLETE_BIBLE_FILE, getCompleteBible())}
                className="inline-flex h-12 items-center gap-2 rounded-md px-5 text-sm font-medium text-fg ring-1 ring-border-strong hover:bg-bg-elevated active:scale-[0.96]"
              >
                <Download className="size-4" strokeWidth={1.75} />
                Download full bible
              </button>
            </div>
            <dl className="mt-14 grid grid-cols-2 gap-6 sm:grid-cols-4">
              {[
                ["24", "Chapters"],
                ["12", "Agents specified"],
                ["12 wks", "Build plan"],
                ["3.5k+", "Lines of spec"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="text-[11px] uppercase tracking-[0.14em] text-fg-subtle">{l}</dt>
                  <dd className="mt-1 font-mono text-2xl tabular-nums tracking-tight">{n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="text-sm font-medium uppercase tracking-[0.14em] text-fg-subtle">
            What you are specifying
          </h2>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            <Feature
              icon={<Shield className="size-4" strokeWidth={1.75} />}
              title="Integrity, not chat"
              body="Claim-level dossiers with evidence graphs, retractions, and a tool-less Judge. No summarizer in a trench coat."
            />
            <Feature
              icon={<Layers className="size-4" strokeWidth={1.75} />}
              title="Big data + graph"
              body="Medallion lakehouse, OpenAlex connectors, Cypher knowledge graph, hybrid search, invalidation walks."
            />
            <Feature
              icon={<GitBranch className="size-4" strokeWidth={1.75} />}
              title="Agentic, testable"
              body="Specialist swarm, MCP tools, debate protocol, aegis-bench gold cases, 12-week implementation path."
            />
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-sm font-medium uppercase tracking-[0.14em] text-fg-subtle">
                All chapters
              </h2>
              <Link
                to="/docs/$slug"
                params={{ slug: "start-here" }}
                className="text-sm text-accent hover:underline"
              >
                Open reader
              </Link>
            </div>
            <div className="mt-8 grid gap-10 lg:grid-cols-2">
              {sections.map((section) => (
                <div key={section}>
                  <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.14em] text-fg-muted">
                    {section}
                  </h3>
                  <ul className="divide-y divide-border rounded-xl bg-bg-elevated ring-1 ring-border">
                    {chapters
                      .filter((c) => c.section === section)
                      .map((c) => (
                        <li key={c.slug}>
                          <Link
                            to="/docs/$slug"
                            params={{ slug: c.slug }}
                            className="flex gap-4 px-4 py-3.5 hover:bg-bg-subtle"
                          >
                            <span className="w-6 shrink-0 font-mono text-xs text-fg-subtle tabular-nums">
                              {c.number}
                            </span>
                            <span>
                              <span className="block text-sm font-medium">{c.title}</span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">
                                {c.blurb}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-xs text-fg-subtle sm:px-6 sm:flex-row sm:items-center sm:justify-between">
            <p>AEGIS — Autonomous Evidence Graph for Integrity & Synthesis.</p>
            <p>Specification for an open-source CV flagship. Not a chatbot.</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <article className="rounded-xl bg-bg-elevated p-5 ring-1 ring-border">
      <div className="flex size-9 items-center justify-center rounded-md bg-bg-subtle text-accent">
        {icon}
      </div>
      <h3 className="mt-4 text-[15px] font-medium">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">{body}</p>
    </article>
  );
}
