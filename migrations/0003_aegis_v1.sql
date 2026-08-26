-- AEGIS v1 hardening — schema-level guarantees for the states the engine now
-- actually produces, plus a missing reverse-lookup index.
--
-- Everything here is idempotent: the migration tracker normally ensures a
-- single application, but these statements are written so a re-run (or an
-- environment that skipped tracking) cannot corrupt anything.

-- The orchestrator owns the investigation lifecycle and marks crashed runs
-- 'failed' (aegis-launch.markInvestigationFailed); this pins the vocabulary
-- every reader — SSE stream, cockpit, /v1 API — may legitimately observe.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'aeg_inv_status_check'
  ) then
    alter table aeg_investigations
      add constraint aeg_inv_status_check
      check (status in ('running', 'complete', 'failed'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'aeg_finding_severity_check'
  ) then
    alter table aeg_findings
      add constraint aeg_finding_severity_check
      check (severity in ('critical', 'high', 'medium', 'low', 'info'));
  end if;
end $$;

-- Author → papers reverse lookups had no index; the composite PK only covers
-- paper → authors. Dossier author pages and citation-cartel traversals hit
-- this direction too.
create index if not exists aeg_paper_authors_author on aeg_paper_authors (author_id);