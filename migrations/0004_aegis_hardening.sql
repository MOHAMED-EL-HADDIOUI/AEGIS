-- AEGIS hardening — audit-driven schema constraints and performance indexes.
--
-- Idempotent: safe to re-run. Adds missing CHECK constraints and indexes
-- identified in the 2026-08-28 multi-disciplinary audit.

-- Pin the paper status vocabulary at the schema level (was comment-only).
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'aeg_paper_status_check'
  ) then
    alter table aeg_papers
      add constraint aeg_paper_status_check
      check (status in ('active', 'retracted', 'corrected', 'expression_of_concern'));
  end if;
end $$;

-- Filtered queries by severity (cockpit + /v1 dossier sort).
create index if not exists aeg_findings_severity on aeg_findings (severity);

-- listInvestigations ORDER BY started_ms DESC — currently full-scans.
create index if not exists aeg_inv_started on aeg_investigations (started_ms desc);
