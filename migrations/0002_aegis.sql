-- AEGIS v0.1 — embedded implementation of the build bible's data model.
--
-- One unified knowledge graph (`aeg_edges`, polymorphic endpoints) over the
-- entity tables, plus the investigation runtime (findings, events, dossiers)
-- and the eval harness (gold cases, reports).
--
-- Columns named gt_* are HIDDEN GROUND TRUTH written by the seeder and read
-- ONLY by the eval runner — never returned by cockpit-facing queries.
--
-- All rows are unowned demo data (auth stays off; AGENTS.md §0.5).

create table if not exists aeg_meta (
  key text primary key,
  value jsonb not null
);

-- ── sources & actors ────────────────────────────────────────────────────────

create table if not exists aeg_sources (
  id text primary key,
  name text not null,
  kind text not null,               -- index | registry | preprint | journal
  url text,
  reliability int not null default 70
);

create table if not exists aeg_institutions (
  id text primary key,
  name text not null,
  country text not null default 'US'
);

create table if not exists aeg_funders (
  id text primary key,
  name text not null,
  flagged int not null default 0    -- publicly known predatory funder
);

create table if not exists aeg_authors (
  id text primary key,
  name text not null,
  institution_id text references aeg_institutions(id),
  mill_id text                      -- hidden ground truth
);

-- ── knowledge objects ───────────────────────────────────────────────────────

create table if not exists aeg_papers (
  id text primary key,
  title text not null,
  abstract text not null,
  venue text not null,
  year int not null,
  doi text not null unique,
  source_id text references aeg_sources(id),
  status text not null default 'active',
  -- active | retracted | corrected | expression_of_concern
  status_reason text,
  status_year int,
  cited_by_count int not null default 0,
  -- hidden ground truth:
  mill_id text,
  gt_kinds text not null default '' -- csv of planted fraud kinds
);

create table if not exists aeg_paper_authors (
  paper_id text not null references aeg_papers(id),
  author_id text not null references aeg_authors(id),
  pos int not null default 0,
  primary key (paper_id, author_id)
);

create table if not exists aeg_claims (
  id text primary key,
  paper_id text not null references aeg_papers(id),
  text text not null,
  kind text not null default 'empirical', -- empirical | methodological | review
  metric text,
  metric_value real,
  unit text,
  direction text,                   -- up | down | flat | null
  condition_tag text,
  sample_n int,
  p_value real,
  stat_mean real,
  stat_sd real,
  ord_ix int not null default 0
);
create index if not exists aeg_claims_paper on aeg_claims (paper_id);
create index if not exists aeg_claims_metric on aeg_claims (metric, condition_tag);

create table if not exists aeg_datasets (
  id text primary key,
  name text not null,
  modality text not null,
  license text not null,
  source_url text,
  size_rows int not null default 0,
  year int not null default 2024,
  notes text,
  gt_contaminated_pct int not null default 0
);

create table if not exists aeg_models (
  id text primary key,
  name text not null,
  task text not null,
  base_model text,
  dataset_id text references aeg_datasets(id),
  params_m real,
  year int not null default 2025
);

-- ── unified knowledge graph ─────────────────────────────────────────────────

create table if not exists aeg_edges (
  src_type text not null,           -- paper|author|institution|funder|dataset|model
  src_id text not null,
  rel text not null,
  dst_type text not null,
  dst_id text not null,
  meta jsonb,
  primary key (src_type, src_id, rel, dst_type, dst_id)
);
create index if not exists aeg_edges_dst_ix on aeg_edges (dst_type, dst_id);

-- ── investigation runtime ───────────────────────────────────────────────────

create table if not exists aeg_investigations (
  id text primary key,
  target_type text not null,        -- paper|model|dataset
  target_id text not null,
  target_label text not null,
  corpus_version int not null,
  status text not null default 'running',
  score int not null default 100,
  verdict text not null default '',
  summary text not null default '',
  trust jsonb not null default '[]',
  distrust jsonb not null default '[]',
  dissent jsonb not null default '{}',
  started_ms bigint not null,
  finished_ms bigint
);
create index if not exists aeg_inv_target on aeg_investigations (target_type, target_id);

create table if not exists aeg_findings (
  id text primary key,
  investigation_id text not null references aeg_investigations(id),
  agent text not null,
  kind text not null,
  severity text not null,           -- critical|high|medium|low|info
  polarity text not null default 'negative', -- negative|positive
  target_type text not null,
  target_id text not null,
  title text not null,
  detail text not null,
  evidence jsonb not null default '{}',
  confidence real not null default 0.8
);
create index if not exists aeg_findings_inv on aeg_findings (investigation_id);

create table if not exists aeg_events (
  seq bigserial primary key,
  investigation_id text not null references aeg_investigations(id),
  ms int not null,                  -- elapsed since investigation start
  agent text not null,
  phase text not null,              -- start | finding | done
  level text not null default 'info', -- info | warn | alert | ok
  message text not null
);
create index if not exists aeg_events_inv on aeg_events (investigation_id, seq);

-- ── eval harness ────────────────────────────────────────────────────────────

create table if not exists aeg_gold_cases (
  id text primary key,
  label text not null,
  target_type text not null,
  target_id text not null,
  expect_kinds jsonb not null,      -- finding kinds that must appear
  forbid_critical int not null default 0 -- 1 => clean control: no crit/high
);

create table if not exists aeg_eval_reports (
  id text primary key,
  created_ms bigint not null,
  metrics jsonb not null,
  per_agent jsonb not null,
  cases jsonb not null
);
