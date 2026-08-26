import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, FlaskConical, Loader2, Play, XCircle } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { getLatestEval, runEvalNow } from "@/lib/aegis-server";

export const Route = createFileRoute("/eval")({ component: EvalPage });

function EvalPage() {
  const [state, setState] = useState<Awaited<ReturnType<typeof getLatestEval>> | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(() => {
    getLatestEval()
      .then(setState)
      .catch(() => undefined);
  }, []);

  useEffect(load, [load]);

  async function rerun() {
    setRunning(true);
    try {
      await runEvalNow();
      load();
    } finally {
      setRunning(false);
    }
  }

  const report = state?.report ?? null;

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Link
          to="/cockpit"
          className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} /> Back to cockpit
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">
              AEGIS-Bench v0.1
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Detection eval
            </h1>
            <p className="mt-2 max-w-xl text-[15px] text-fg-muted">
              Every gold case — planted fraud plus clean controls — is replayed through the real
              pipeline and scored against hidden ground truth.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void rerun()}
            disabled={running}
            className="inline-flex h-11 items-center gap-2 rounded-md bg-fg px-5 text-sm font-medium text-bg disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" strokeWidth={1.75} />
            )}
            {running ? "Replaying 11 cases…" : "Run full eval"}
          </button>
        </div>

        {!report ? (
          <div className="mt-14 flex flex-col items-center gap-3 rounded-lg border border-dashed border-border p-12 text-center">
            <FlaskConical className="size-8 text-fg-subtle" strokeWidth={1.25} />
            <p className="text-sm font-medium">No eval report yet</p>
            <p className="max-w-sm text-xs text-fg-subtle">
              Run the full bench to replay every gold case through the agent swarm and produce
              precision / recall / F1 per agent.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Tile
                label="Pass rate"
                value={`${Math.round(report.passRate * 100)}%`}
                sub={`${report.casesPassed}/${report.casesRun} cases`}
                accent
              />
              <Tile label="Precision" value={report.precision.toFixed(2)} />
              <Tile label="Recall" value={report.recall.toFixed(2)} />
              <Tile label="F1" value={report.f1.toFixed(2)} accent />
              <Tile
                label="Corpus"
                value={`v${report.corpusVersion}`}
                sub={new Date(report.createdMs).toLocaleString()}
              />
              <Tile
                label="Judge invention"
                value={
                  report.inventionRate == null ? "—" : `${(report.inventionRate * 100).toFixed(1)}%`
                }
                sub={
                  report.inventionRate == null ? "no LLM judge ran" : "unresolvable judge citations"
                }
              />
            </div>

            <section className="mt-8 overflow-hidden rounded-lg border border-border">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-bg-elevated text-xs uppercase tracking-[0.12em] text-fg-subtle">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Agent</th>
                    <th className="px-3 py-2.5 font-medium">TP</th>
                    <th className="px-3 py-2.5 font-medium">FP</th>
                    <th className="px-3 py-2.5 font-medium">FN</th>
                    <th
                      className="px-3 py-2.5 font-medium"
                      title="Share of this agent's findings that were false alarms — on clean controls every finding counts"
                    >
                      FP rate
                    </th>
                    <th className="px-3 py-2.5 font-medium">Precision</th>
                    <th className="px-3 py-2.5 font-medium">Recall</th>
                    <th className="px-3 py-2.5 font-medium">F1</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[13px]">
                  {report.perAgent.map((a) => (
                    <tr key={a.agent} className="border-t border-border">
                      <td className="px-4 py-2 font-sans capitalize text-fg-muted">
                        {a.agent.replace(/-/g, " ")}
                      </td>
                      <td className="px-3 py-2">{a.tp}</td>
                      <td className="px-3 py-2 text-[#D97B3F]">{a.fp > 0 ? a.fp : ""}</td>
                      <td className="px-3 py-2 text-[#E05D5D]">{a.fn > 0 ? a.fn : ""}</td>
                      <td className="px-3 py-2">
                        {a.fp + a.tp > 0 ? `${Math.round(a.fpRate * 100)}%` : ""}
                      </td>
                      <td className="px-3 py-2">{a.precision.toFixed(2)}</td>
                      <td className="px-3 py-2">{a.recall.toFixed(2)}</td>
                      <td className="px-3 py-2 font-semibold">{a.f1.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="mt-6 space-y-2">
              <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">Cases</p>
              {report.cases.map((c) => (
                <div
                  key={c.caseId}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-4 py-3 ${
                    c.passed
                      ? "border-[#7A9E9F]/25 bg-[#7A9E9F]/6"
                      : "border-[#E05D5D]/30 bg-[#E05D5D]/6"
                  }`}
                >
                  {c.passed ? (
                    <CheckCircle2 className="size-4 shrink-0 text-[#7A9E9F]" strokeWidth={1.75} />
                  ) : (
                    <XCircle className="size-4 shrink-0 text-[#E05D5D]" strokeWidth={1.75} />
                  )}
                  <span className="text-sm font-medium">{c.label}</span>
                  <span className="font-mono text-xs text-fg-subtle">
                    {c.targetType}:{c.targetId}
                  </span>
                  <span className="ml-auto font-mono text-xs text-fg-muted">
                    score {c.score} · {c.verdict}
                  </span>
                  {c.missed.length > 0 ? (
                    <span className="w-full text-xs text-[#E05D5D]">
                      missed: {c.missed.join(", ")}
                    </span>
                  ) : null}
                  {c.unexpected.length > 0 ? (
                    <span className="w-full text-xs text-[#D9A13F]">
                      unexpected: {c.unexpected.join(", ")}
                    </span>
                  ) : null}
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-bg-elevated p-4">
      <p className="text-[11px] uppercase tracking-[0.14em] text-fg-subtle">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-semibold ${accent ? "text-accent" : ""}`}>
        {value}
      </p>
      {sub ? <p className="mt-0.5 text-[11px] text-fg-subtle">{sub}</p> : null}
    </div>
  );
}
