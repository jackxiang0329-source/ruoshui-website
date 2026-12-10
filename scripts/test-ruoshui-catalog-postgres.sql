\set ON_ERROR_STOP on
-- Disposable fixture database only. Never execute against production.
-- Fail before any DDL or DML unless the operator explicitly confirms a disposable fixture.
\if :{?ruoshui_fixture}
\else
\set ruoshui_fixture ''
\endif
SELECT (:'ruoshui_fixture' = 'disposable-ci-only'
 AND current_database() = 'rs_catalog'
 AND session_user = 'postgres' AND current_user = 'postgres'
 AND to_regclass('public.rs_public_catalog') IS NULL
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'rs_catalog_reader')) AS fixture_confirmed \gset
\if :fixture_confirmed
\else
DO $fixture_guard$ BEGIN RAISE EXCEPTION 'Refusing fixture: require explicit opt-in and a fresh disposable rs_catalog database'; END $fixture_guard$;
\endif
BEGIN;
\ir ../cloudflare-rh/catalog-migrations/postgres/0001_public_catalog.sql
\ir ../cloudflare-rh/catalog-migrations/postgres/0001_public_catalog.sql
INSERT INTO public.rs_public_catalog VALUES
 ('a','math','代数',1,'2026-12-10T00:00:00Z'),
 ('b','math','分析',1,'2026-12-10T00:00:00Z'),
 ('c','math','未发布',0,'2026-12-10T00:00:00Z'),
 ('d','physics','力学',1,'2026-12-10T00:00:00Z');
CREATE ROLE rs_catalog_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO rs_catalog_reader;
GRANT SELECT ON public.rs_public_catalog TO rs_catalog_reader;
SET LOCAL ROLE rs_catalog_reader;
DO $$
BEGIN
 IF current_database()<>'rs_catalog' OR current_user<>'rs_catalog_reader' THEN RAISE EXCEPTION 'identity mismatch'; END IF;
 IF NOT has_table_privilege('public.rs_public_catalog','SELECT') OR has_table_privilege('public.rs_public_catalog','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege('public.rs_public_catalog','INSERT,UPDATE,REFERENCES') OR has_schema_privilege('public','CREATE') THEN RAISE EXCEPTION 'privilege mismatch'; END IF;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=current_user AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'elevated role'; END IF;
 IF (SELECT array_agg(id ORDER BY id) FROM public.rs_public_catalog WHERE subject='math' AND published=1 AND id>'') IS DISTINCT FROM ARRAY['a','b']::text[] THEN RAISE EXCEPTION 'published query mismatch'; END IF;
 IF (SELECT id FROM public.rs_public_catalog WHERE subject='math' AND published=1 AND id>'a' ORDER BY id LIMIT 1) IS DISTINCT FROM 'b' THEN RAISE EXCEPTION 'pagination mismatch'; END IF;
 BEGIN UPDATE public.rs_public_catalog SET title='forbidden' WHERE id='a'; RAISE EXCEPTION 'write was allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.rs_public_catalog WHERE id='a'; RAISE EXCEPTION 'delete was allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT id,subject,title,published_at FROM public.rs_public_catalog WHERE false;
RESET ROLE;
ROLLBACK;
\echo PostgreSQL fixture schema, role permissions, publication filter and pagination passed.
