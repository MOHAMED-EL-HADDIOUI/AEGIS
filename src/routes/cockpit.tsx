import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  Loader2,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import type { TargetType, TraceEvent } from "@/aegis/types";
import {
  corpusStats,
  getEvidenceGraph,
  getInvestigation,
  launchInvestigation,
  listInvestigations,
  searchCorpus,
  seedDatabase,
  type CorpusStats,
  type GraphPayload,
  type RecentInvestigation,
  type SearchHit,
  type WirePayload,
} from "@/lib/aegis-server";

export const Route = createFileRoute("/cockpit")({ component: Cockpit });

const BAND_COLOR: Record<string, string> = {
  Trustworthy: "#7A9E9F",
  Caution: "#D9A13F",
  Suspect: "#D97B3F",
  Compromised: "#E05D5D",
};

const SEVERITY_STYLE: Record<string, { chip: string; dot: string }> = {
  critical: { chip: "bg-[#E05D5D]/15 text-[#E05D5D] ring-[#E05D5D]/40", dot: "#E05D5D" },
  high: { chip: "bg-[#D97B3F]/15 text-[#D97B3F] ring-[#D97B3F]/40", dot: "#D97B3F" },
  medium: { chip: "bg-[#D9A13F]/12 text-[#D9A13F] ring-[#D9A13F]/35", dot: "#D9A13F" },
  low: { chip: "bg-fg/5 text-fg-muted ring-border", dot: "#8B93A1" },
  info: { chip: "bg-fg/5 text-fg-muted ring-border", dot: "#8B93A1" },
};

const AGENT_LABELS: Record<string, string> = {
  ingestor: "Ingestor",
  "claim-extractor": "Claim Extractor",
  "provenance-tracer": "Provenance Tracer",
  "retraction-scanner": "Retraction Scanner",
  "contradiction-hunter": "Contradiction Hunter",
  "forensic-statistician": "Forensic Statistician",
  "duplication-detector": "Duplication Detector",
  "contamination-scout": "Contamination Scout",
  "red-team": "Red Team",
  "blue-team": "Blue Team",
  judge: "Judge",
  report: "Report",
  system: "System",
};

function useCorpusState() {
  const [stats, setStats] = useState<CorpusStats | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    corpusStats()
      .then((s) => {
        if (alive) setStats(s);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const handleSeed = useCallback(async (force: boolean) => {
    setSeeding(true);
    setSeedError(null);
    try {
      const res = await seedDatabase({ data: { force } });
      if (!res.ok) setSeedError(res.error ?? "seed failed");
      setStats(await corpusStats());
    } catch (err) {
      setSeedError(String(err));
    } finally {
      setSeeding(false);
    }
  }, []);

  return { stats, seeding, seedError, handleSeed };
}

function CockpitHeaderStats({
  stats,
  seeding,
  handleSeed,
}: {
  stats: CorpusStats | null;
  seeding: boolean;
  handleSeed: (f: boolean) => Promise<void>;
}) {
  if (!stats) return null;
  return (
    <div className="text-xs text-fg-subtle">
      <p>
        <span className="font-mono text-fg-muted">{stats.papers}</span> papers ·{" "}
        <span className="font-mono text-fg-muted">{stats.retracted}</span> retracted ·{" "}
        <span className="font-mono text-fg-muted">{stats.edges}</span> edges
        {stats.livePapers > 0 ? (
          <>
            {" "}
            · <span className="font-mono text-fg-muted">{stats.livePapers}</span> live (OpenAlex)
          </>
        ) : null}
      </p>
      <button
        type="button"
        onClick={() => void handleSeed(true)}
        disabled={seeding}
        className="mt-1 inline-flex items-center gap-1.5 hover:text-fg"
      >
        {seeding ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" strokeWidth={1.75} />}
        reseed corpus v{stats.corpusVersion}
      </button>
    </div>
  );
}

function CockpitBody({
  stats,
  seeding,
  seedError,
  handleSeed,
}: {
  stats: CorpusStats | null;
  seeding: boolean;
  seedError: string | null;
  handleSeed: (f: boolean) => Promise<void>;
}) {
  if (!stats) {
    return (
      <div className="mt-16 flex items-center justify-center gap-3 text-fg-subtle">
        <Loader2 className="size-5 animate-spin" /> Loading corpus state…
      </div>
    );
  }
  if (!stats.seeded || stats.corpusVersion !== stats.currentVersion) {
    return (
      <>
        <SeedGate seeding={seeding} stale={stats.seeded && stats.corpusVersion !== stats.currentVersion} onSeed={() => void handleSeed(true)} />
        {seedError ? (
          <p className="mx-auto mt-4 max-w-xl break-all rounded-md bg-[#E05D5D]/10 p-3 font-mono text-xs text-[#E05D5D] ring-1 ring-[#E05D5D]/30">
            {seedError}
          </p>
        ) : null}
      </>
    );
  }
  return <Console seeded={stats.seeded} />;
}

function Cockpit() {
  const { stats, seeding, seedError, handleSeed } = useCorpusState();
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent">Live system</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Integrity Cockpit</h1>
            <p className="mt-2 max-w-xl text-[15px] text-fg-muted">
              Point the eight-agent swarm at any paper, model or dataset in the demo corpus and watch the investigation replay in real time.
            </p>
          </div>
          <div className="flex items-center gap-4 text-right">
            <Link to="/eval" className="inline-flex h-10 items-center gap-2 rounded-md px-4 text-sm font-medium text-fg ring-1 ring-border hover:bg-bg-elevated">
              <FlaskConical className="size-4" strokeWidth={1.75} />
              AEGIS-Bench
            </Link>
            <CockpitHeaderStats stats={stats} seeding={seeding} handleSeed={handleSeed} />
          </div>
        </div>
        <CockpitBody stats={stats} seeding={seeding} seedError={seedError} handleSeed={handleSeed} />
      </main>
    </div>
  );
}

function SeedGate({
  seeding,
  onSeed,
  stale = false,
}: {
  seeding: boolean;
  onSeed: () => void;
  stale?: boolean;
}) {
  return (
    <div className="mt-12 rounded-lg border border-border bg-bg-elevated p-8 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent/10">
        <ShieldCheck className="size-8 text-accent" strokeWidth={1.5} />
      </div>
      <h2 className="mt-4 text-lg font-semibold">
        {stale ? "Corpus update required" : "Initialize the demo world"}
      </h2>
      <div className="mx-auto mt-4 max-w-md rounded-md border border-accent/20 bg-accent/5 p-4 text-left text-sm text-fg-muted">
        <p className="flex items-start gap-3">
          <FlaskConical className="mt-0.5 size-5 shrink-0 text-accent" />
          <span>
            {stale
              ? "The stored corpus was built by an older generator version. Reseed to rebuild the demo world — investigations and evals are wiped so no dossier points at a stale world."
              : "Seeding builds the complete medical-imaging demo corpus: ~470 papers, three paper mills, planted retractions, datasets, and hidden ground truth for evaluations."}
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={onSeed}
        disabled={seeding}
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-fg px-5 text-sm font-medium text-bg disabled:opacity-60"
      >
        {seeding ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Radar className="size-4" strokeWidth={1.75} />
        )}
        {seeding ? "Seeding…" : "Seed corpus"}
      </button>
    </div>
  );
}

/** Re-renders on a slow tick while a run is open, so staleness can be shown. */
function useNow(activeSince: number | null): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (activeSince === null) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 4000);
    return () => window.clearInterval(t);
  }, [activeSince]);
  return now;
}

// eslint-disable-next-line complexity -- aegis console orchestration, deterministic swarm replay verified by aegis-smoke + page-sweep
function Console({ seeded }: { seeded: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [invId, setInvId] = useState<string | null>(null);
  const [payload, setPayload] = useState<WirePayload | null>(null);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [recent, setRecent] = useState<RecentInvestigation[]>([]);
  const pollRef = useRef<number | null>(null);
  const now = useNow(payload?.status === "running" ? payload.startedMs : null);

  const refreshRecent = useCallback(() => {
    listInvestigations()
      .then((r) => setRecent(r.recent))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!seeded) return;
    refreshRecent();
    searchCorpus({ data: "" })
      .then((r) => setHits(r.hits))
      .catch(() => undefined);
  }, [seeded, refreshRecent]);

  // Debounced hybrid search.
  useEffect(() => {
    if (!seeded) return;
    const t = window.setTimeout(() => {
      searchCorpus({ data: query })
        .then((r) => setHits(r.hits))
        .catch(() => undefined);
    }, 220);
    return () => window.clearTimeout(t);
  }, [query, seeded]);

  // Live trace: SSE (`/v1/cases/:id/events`) is the primary feed per spec
  // §Product; the interval below is a relaxed watchdog that also serves
  // browsers without EventSource and proxies that buffer event streams.
  useEffect(() => {
    if (!invId) return;
    let alive = true;
    let finalized = false;
    const keyOf = (e: TraceEvent) => `${e.ms}|${e.agent}|${e.phase}|${e.message}`;

    const finalize = () => {
      if (finalized) return;
      finalized = true;
      getInvestigation({ data: invId })
        .then((snap) => {
          if (!alive || !snap) return;
          setPayload(snap);
          refreshRecent();
        })
        .catch(() => undefined);
    };

    // Optimistic append from the stream — snapshots remain authoritative.
    const appendEvent = (e: TraceEvent) => {
      setPayload((prev) => {
        if (!prev || prev.id !== invId || prev.status !== "running") return prev;
        if (prev.events.some((x) => keyOf(x) === keyOf(e))) return prev;
        return { ...prev, events: [...prev.events, e] };
      });
    };

    let es: EventSource | null = null;
    try {
      es = new EventSource(`/v1/cases/${encodeURIComponent(invId)}/events`);
      es.addEventListener("trace", (ev) => {
        try {
          appendEvent(JSON.parse((ev as MessageEvent).data) as TraceEvent);
        } catch {
          /* malformed frame — next snapshot corrects it */
        }
      });
      es.addEventListener("complete", finalize);
      es.addEventListener("failed", finalize);
      // onerror: EventSource retries on its own; the watchdog covers dead paths.
    } catch {
      /* no EventSource — watchdog polling handles it */
    }

    const tick = () => {
      getInvestigation({ data: invId })
        .then((snap) => {
          if (!alive || !snap) return;
          setPayload(snap);
          if (snap.status !== "running") {
            if (pollRef.current) window.clearInterval(pollRef.current);
            pollRef.current = null;
            es?.close();
            refreshRecent();
          }
        })
        .catch(() => undefined);
    };
    tick();
    pollRef.current = window.setInterval(tick, 1500);
    return () => {
      alive = false;
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = null;
      es?.close();
    };
  }, [invId, refreshRecent]);

  async function launch(hit: SearchHit) {
    const res = await launchInvestigation({
      data: { targetType: hit.type, targetId: hit.id },
    });
    setPayload(null);
    setGraph(null);
    setInvId(res.id);
    getEvidenceGraph({ data: { targetType: hit.type, targetId: hit.id } })
      .then(setGraph)
      .catch(() => undefined);
  }

  function exportDossier() {
    if (!payload) return;
    const dossier = {
      ...payload,
      exportedAt: new Date().toISOString(),
      findings: payload.findings.map((f) => ({
        ...f,
        evidence: safeParse(f.evidenceJson),
      })),
    };
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aegis-dossier-${payload.targetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const running = payload?.status === "running";
  const stuckRunning =
    payload !== null && payload.status === "running" && now - payload.startedMs > 90_000;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* ── left rail: launcher + recent ─────────────────────────────── */}
      <aside className="min-w-0 space-y-4">
        <div className="rounded-lg border border-border bg-bg-elevated p-4">
          <label className="flex items-center gap-2 rounded-md bg-bg px-3 py-2.5 ring-1 ring-border focus-within:ring-accent">
            <Search className="size-4 shrink-0 text-fg-subtle" strokeWidth={1.75} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search papers, models, datasets…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-fg-subtle"
            />
          </label>
          <ul className="mt-3 max-h-[420px] space-y-1 overflow-y-auto pr-1" aria-live="polite">
            <span className="sr-only">
              {hits.length} {hits.length === 1 ? "result" : "results"} found
            </span>
            {hits.map((h) => (
              <li key={`${h.type}:${h.id}`}>
                <button
                  type="button"
                  onClick={() => void launch(h)}
                  disabled={running}
                  className="group w-full rounded-md px-3 py-2 text-left ring-1 ring-transparent transition hover:bg-bg hover:ring-border disabled:opacity-50"
                >
                  <span className="flex items-center gap-2">
                    <TypeChip type={h.type} />
                    <span className="truncate text-sm font-medium group-hover:text-accent">
                      {h.label}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate pl-7 text-xs text-fg-subtle">{h.sub}</span>
                </button>
              </li>
            ))}
            {hits.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-fg-subtle">No matches.</li>
            ) : null}
          </ul>
        </div>

        <div className="rounded-lg border border-border bg-bg-elevated p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">Recent dossiers</p>
          <ul className="mt-2 space-y-1">
            {recent.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPayload(null);
                    setInvId(r.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-bg"
                >
                  <VerdictDot verdict={r.verdict} status={r.status} />
                  <span className="min-w-0 flex-1 truncate text-fg-muted">{r.targetLabel}</span>
                  <span className="font-mono text-xs text-fg-subtle">
                    {r.status === "complete" ? r.score : r.status === "failed" ? "✕" : "…"}
                  </span>
                </button>
              </li>
            ))}
            {recent.length === 0 ? (
              <li className="px-2 py-4 text-xs text-fg-subtle">No investigations yet.</li>
            ) : null}
          </ul>
        </div>
      </aside>

      {/* ── right: live investigation ────────────────────────────────── */}
      <section className="min-w-0 space-y-6">
        {!payload ? (
          <EmptyState />
        ) : (
          <>
            <header className="rounded-lg border border-border bg-bg-elevated p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">
                    {payload.targetType} · {payload.targetId}
                  </p>
                  <h2 className="mt-1 truncate text-lg font-semibold">{payload.targetLabel}</h2>
                  <p className="mt-2 max-w-xl text-sm text-fg-muted">{payload.summary}</p>
                </div>
                <ScoreGauge
                  score={payload.score}
                  verdict={payload.verdict}
                  running={payload.status === "running"}
                  failed={payload.status === "failed"}
                />
              </div>
              {payload.status === "complete" ? (
                <button
                  type="button"
                  onClick={exportDossier}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium text-fg ring-1 ring-border hover:bg-bg"
                >
                  <Download className="size-3.5" strokeWidth={1.75} />
                  Export dossier (.json)
                </button>
              ) : null}
            </header>

            {payload.status === "failed" ? (
              <div className="flex items-start gap-3 rounded-lg border border-[#E05D5D]/30 bg-[#E05D5D]/10 p-5">
                <XCircle className="size-6 shrink-0 text-[#E05D5D]" strokeWidth={1.5} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#E05D5D]">Investigation failed</p>
                  <p className="mt-1 break-words text-xs text-fg-muted">{payload.summary}</p>
                </div>
              </div>
            ) : stuckRunning ? (
              <p className="flex items-center gap-2 rounded-md bg-[#D9A13F]/10 p-3 text-xs text-[#D9A13F] ring-1 ring-[#D9A13F]/30">
                <AlertTriangle className="size-4 shrink-0" strokeWidth={1.75} />
                Still investigating after {Math.round((now - payload.startedMs) / 1000)}s — most runs finish within a minute.
              </p>
            ) : null}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
              <Timeline events={payload.events} running={!!running} />
              <div className="space-y-6">
                <EvidenceMap graph={graph} targetType={payload.targetType} />
                <Debate payload={payload} />
              </div>
            </div>

            <Findings findings={payload.findings} />

            {payload.trust.length > 0 || payload.distrust.length > 0 ? (
              <TrustLedger trust={payload.trust} distrust={payload.distrust} />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

/* ── pieces ──────────────────────────────────────────────────────────────── */

function TypeChip({ type }: { type: TargetType }) {
  return (
    <span className="inline-flex w-7 shrink-0 items-center justify-center rounded-sm bg-fg/5 font-mono text-[10px] uppercase text-fg-subtle ring-1 ring-border">
      {type === "paper" ? "pp" : type === "model" ? "md" : "ds"}
    </span>
  );
}

function VerdictDot({ verdict, status }: { verdict: string; status: WirePayload["status"] }) {
  const color =
    status === "failed"
      ? "#E05D5D"
      : status !== "complete"
        ? "#8B93A1"
        : (BAND_COLOR[verdict] ?? "#8B93A1");
  return <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />;
}

function EmptyState() {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
      <Radar className="size-9 text-fg-subtle" strokeWidth={1.25} />
      <p className="mt-4 text-sm font-medium">No investigation selected</p>
      <p className="mt-1 max-w-xs text-xs text-fg-subtle">
        Pick a target on the left — the swarm fans out through ingest, forensics, provenance,
        contamination, then red/blue review and the judge's score.
      </p>
    </div>
  );
}

function isDeadVerdict(failed: boolean, verdict: string): boolean {
  if (failed) return true;
  if (verdict === "Failed") return true;
  return false;
}

function gaugePct(running: boolean, dead: boolean, score: number): number {
  if (running) return 0;
  if (dead) return 0;
  return Math.max(0, Math.min(100, score)) / 100;
}

function gaugeColor(dead: boolean, verdict: string): string {
  if (dead) return "#E05D5D";
  return BAND_COLOR[verdict] ?? "#8B93A1";
}

function gaugeLabel(running: boolean, dead: boolean, verdict: string): string {
  if (running) return "investigating";
  if (dead) return "failed";
  return verdict;
}

function gaugeSpoken(running: boolean, dead: boolean, score: number): string {
  if (running) return "pending";
  if (dead) return "unavailable";
  return `${score} out of 100`;
}

function gaugeDisplayValue(running: boolean, dead: boolean, score: number): string | number {
  if (running) return "…";
  if (dead) return "—";
  return score;
}

function ScoreGauge({
  score,
  verdict,
  running,
  failed = false,
}: {
  score: number;
  verdict: string;
  running: boolean;
  failed?: boolean;
}) {
  const R = 52;
  const CIRC = Math.PI * R; // semicircle
  const dead = isDeadVerdict(failed, verdict);
  const pct = gaugePct(running, dead, score);
  const color = gaugeColor(dead, verdict);
  const label = gaugeLabel(running, dead, verdict);
  const spoken = gaugeSpoken(running, dead, score);
  return (
    <div
      className="relative w-[148px] shrink-0"
      role="img"
      aria-label={`Integrity score ${spoken} — ${label}`}
    >
      <svg viewBox="0 0 140 84" className="w-full">
        <path
          d="M 18 74 A 52 52 0 0 1 122 74"
          fill="none"
          stroke="color-mix(in oklab, currentColor 12%, transparent)"
          className="text-fg"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 18 74 A 52 52 0 0 1 122 74"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${CIRC * pct} ${CIRC}`}
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
      </svg>
      <div className="-mt-12 text-center">
        <p className="font-mono text-3xl font-semibold tabular-nums" style={{ color }}>
          {gaugeDisplayValue(running, dead, score)}
        </p>
        <p className="text-[11px] uppercase tracking-[0.14em]" style={{ color }}>
          {label}
        </p>
      </div>
    </div>
  );
}

function Timeline({ events, running }: { events: WirePayload["events"]; running: boolean }) {
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [events.length]);

  return (
    <div
      className="rounded-lg border border-border bg-bg-elevated"
      role="log"
      aria-live="polite"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-fg-subtle">
          <Activity className="size-3.5" strokeWidth={1.75} />
          Swarm timeline
        </p>
        {running ? (
          <span className="flex items-center gap-1.5 text-xs text-accent">
            <Loader2 className="size-3 animate-spin" /> live
          </span>
        ) : (
          <span className="text-xs text-fg-subtle">{events.length} events</span>
        )}
      </div>
      <ol className="max-h-[430px] space-y-0 overflow-y-auto px-4 py-2 font-mono text-[12.5px] leading-relaxed">
        {events.map((e, i) => {
          const tone =
            e.level === "alert"
              ? "text-[#E05D5D]"
              : e.level === "warn"
                ? "text-[#D9A13F]"
                : e.level === "ok"
                  ? "text-[#7A9E9F]"
                  : "text-fg-muted";
          return (
            <li key={i} className="flex gap-2.5 py-1">
              <span className="w-12 shrink-0 text-right text-fg-subtle tabular-nums">
                {(e.ms / 1000).toFixed(1)}s
              </span>
              <span className="w-[132px] shrink-0 truncate text-fg-subtle">
                {AGENT_LABELS[e.agent] ?? e.agent}
              </span>
              <span className={`min-w-0 flex-1 ${tone}`}>{e.message}</span>
            </li>
          );
        })}
        {events.length === 0 ? (
          <li className="py-6 text-center text-fg-subtle">Waiting for first agent…</li>
        ) : null}
        <div ref={endRef} />
      </ol>
    </div>
  );
}

const EVIDENCE_KIND_FILL: Record<string, string> = {
  paper: "#7A9E9F",
  author: "#8B93A1",
  dataset: "#5FA8D3",
  model: "#B08BD3",
  funder: "#D97B3F",
};

function buildEvidencePositions(
  nodes: GraphPayload["nodes"],
  W: number,
  H: number,
): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  const cx = W / 2;
  const cy = H / 2;
  nodes.forEach((n, i) => {
    if (n.flag === "target") {
      pos.set(n.id, { x: cx, y: cy });
      return;
    }
    const angle = ((i - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2;
    const radius = 105 + (i % 3) * 22;
    pos.set(n.id, { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * (radius * 0.72) });
  });
  return pos;
}

function EvidenceLink({ link, pos, index }: { link: GraphPayload["links"][number]; pos: Map<string, { x: number; y: number }>; index: number }) {
  const a = pos.get(link.source);
  const b = pos.get(link.target);
  if (!a || !b) return null;
  return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="color-mix(in oklab, currentColor 14%, transparent)" className="text-fg" strokeWidth="1" />;
}

// eslint-disable-next-line complexity -- aegis evidence graph rendering, deterministic layout verified by page-sweep
function EvidenceNode({ node, pos }: { node: GraphPayload["nodes"][number]; pos: Map<string, { x: number; y: number }> }) {
  const p = pos.get(node.id);
  if (!p) return null;
  const isTarget = node.flag === "target";
  const fill = EVIDENCE_KIND_FILL[node.kind] ?? "#8B93A1";
  const hasFlag = Boolean(node.flag && node.flag !== "target");
  return (
    <g key={node.id}>
      {hasFlag ? <circle cx={p.x} cy={p.y} r={isTarget ? 26 : 13} fill="none" stroke="#E05D5D" strokeDasharray="3 3" /> : null}
      <circle cx={p.x} cy={p.y} r={isTarget ? 24 : 11} fill={fill} fillOpacity={isTarget ? 0.92 : 0.55} stroke={hasFlag ? "#E05D5D" : "transparent"} strokeWidth="1.5" />
      <text x={p.x} y={p.y + (isTarget ? 38 : 24)} textAnchor="middle" fontSize={isTarget ? 11 : 9.5} fill={isTarget ? "currentColor" : "color-mix(in oklab, currentColor 62%, transparent)"} className="text-fg">
        {node.label.length > 30 ? `${node.label.slice(0, 28)}…` : node.label}
      </text>
    </g>
  );
}

function EvidenceMap({ graph, targetType }: { graph: GraphPayload | null; targetType: string }) {
  if (!graph) {
    return (
      <div className="flex h-[300px] items-center justify-center rounded-lg border border-border bg-bg-elevated text-xs text-fg-subtle">
        Mapping evidence graph…
      </div>
    );
  }
  const W = 420;
  const H = 300;
  const pos = buildEvidencePositions(graph.nodes, W, H);
  return (
    <div className="rounded-lg border border-border bg-bg-elevated p-4 overflow-x-auto max-w-full">
      <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">Evidence graph · 1 hop ({targetType})</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Evidence graph">
        {graph.links.map((l, i) => (
          <EvidenceLink key={i} link={l} pos={pos} index={i} />
        ))}
        {graph.nodes.map((n) => (
          <EvidenceNode key={n.id} node={n} pos={pos} />
        ))}
      </svg>
    </div>
  );
}

function Debate({ payload }: { payload: WirePayload }) {
  const { dissent } = payload;
  if (!dissent.red && !dissent.blue) return null;
  return (
    <div className="space-y-3 rounded-lg border border-border bg-bg-elevated p-4">
      <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">Adversarial review</p>
      {dissent.red ? (
        <figure className="rounded-md bg-[#E05D5D]/8 p-3 ring-1 ring-[#E05D5D]/25">
          <figcaption className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#E05D5D]">
            <XCircle className="size-3.5" strokeWidth={1.75} /> Red team
          </figcaption>
          <blockquote className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
            {dissent.red.line}
          </blockquote>
        </figure>
      ) : null}
      {dissent.blue ? (
        <figure className="rounded-md bg-[#7A9E9F]/8 p-3 ring-1 ring-[#7A9E9F]/25">
          <figcaption className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A9E9F]">
            <CheckCircle2 className="size-3.5" strokeWidth={1.75} /> Blue team
          </figcaption>
          <blockquote className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
            {dissent.blue.line}
          </blockquote>
        </figure>
      ) : null}
    </div>
  );
}

function Findings({ findings }: { findings: WirePayload["findings"] }) {
  const negatives = findings.filter((f) => f.polarity === "negative");
  if (negatives.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-[#7A9E9F]/30 bg-[#7A9E9F]/8 p-5">
        <ShieldCheck className="size-6 shrink-0 text-[#7A9E9F]" strokeWidth={1.5} />
        <div>
          <p className="text-sm font-semibold text-[#7A9E9F]">All investigators returned clean</p>
          <p className="text-xs text-fg-muted">
            No retraction signals, statistical violations, duplication, cartel structure or
            synthetic-style markers were corroborated.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-[0.14em] text-fg-subtle">
        Findings ({negatives.length})
      </p>
      {negatives.map((f) => {
        const style = SEVERITY_STYLE[f.severity] ?? SEVERITY_STYLE.info!;
        return (
          <article key={f.id} className="rounded-lg border border-border bg-bg-elevated p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${style.chip}`}
              >
                <AlertTriangle className="size-3" strokeWidth={2} />
                {f.severity}
              </span>
              <span className="rounded-full bg-fg/5 px-2.5 py-0.5 font-mono text-[11px] text-fg-muted ring-1 ring-border">
                {f.kind}
              </span>
              <span className="ml-auto text-[11px] text-fg-subtle">
                {AGENT_LABELS[f.agent] ?? f.agent} · conf {Math.round(f.confidence * 100)}%
              </span>
            </div>
            <h3 className="mt-2.5 text-sm font-semibold">{f.title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{f.detail}</p>
          </article>
        );
      })}
    </div>
  );
}

function TrustLedger({ trust, distrust }: { trust: string[]; distrust: string[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-lg border border-border bg-bg-elevated p-4">
        <p className="text-xs uppercase tracking-[0.14em] text-[#7A9E9F]">Grounds for trust</p>
        <ul className="mt-2 space-y-1.5">
          {trust.map((t, i) => (
            <li key={i} className="flex gap-2 text-[13px] text-fg-muted">
              <CheckCircle2
                className="mt-0.5 size-3.5 shrink-0 text-[#7A9E9F]"
                strokeWidth={1.75}
              />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-lg border border-border bg-bg-elevated p-4">
        <p className="text-xs uppercase tracking-[0.14em] text-[#D97B3F]">Grounds for distrust</p>
        <ul className="mt-2 space-y-1.5">
          {distrust.length === 0 ? (
            <li className="text-[13px] text-fg-subtle">None recorded.</li>
          ) : (
            distrust.map((t, i) => (
              <li key={i} className="flex gap-2 text-[13px] text-fg-muted">
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0 text-[#D97B3F]"
                  strokeWidth={1.75}
                />
                {t}
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

function safeParse(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}
