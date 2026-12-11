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
 AND to_regclass('public.rs_catalog_releases') IS NULL
 AND to_regclass('public.rs_catalog_events') IS NULL
 AND to_regprocedure('public.rs_catalog_reject_history_mutation()') IS NULL
 AND to_regprocedure('public.rs_catalog_event_latest_version()') IS NULL
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'rs_catalog_reader')) AS fixture_confirmed \gset
\if :fixture_confirmed
\else
DO $fixture_guard$ BEGIN RAISE EXCEPTION 'Refusing fixture: require explicit opt-in and a fresh disposable rs_catalog database'; END $fixture_guard$;
\endif
BEGIN;
SET LOCAL search_path = public;
\ir ../cloudflare-rh/catalog-migrations/postgres/0001_public_catalog.sql
\ir ../cloudflare-rh/catalog-migrations/postgres/0001_public_catalog.sql
INSERT INTO public.rs_public_catalog VALUES
 ('a','math','代数',1,'2026-12-10T00:00:00Z'),
 ('b','math','分析',1,'2026-12-10T00:00:00Z'),
 ('c','math','未发布',0,'2026-12-10T00:00:00Z'),
 ('d','physics','力学',1,'2026-12-10T00:00:00Z');
\ir ../cloudflare-rh/catalog-migrations/postgres/0002_catalog_audit.sql
\ir ../cloudflare-rh/catalog-migrations/postgres/0002_catalog_audit.sql
-- Audit schema and constraints, still inside the disposable rollback transaction.
INSERT INTO public.rs_catalog_releases VALUES (0,repeat('a',64),NULL,NULL);
INSERT INTO public.rs_catalog_events VALUES (0,'a','added','approval-a',NULL,'{"id":"a","approvalRef":"approval-a"}');
INSERT INTO public.rs_catalog_releases VALUES (1,repeat('b',64),0,repeat('a',64));
DO $audit_fixture$
BEGIN
 BEGIN INSERT INTO public.rs_catalog_releases VALUES (2,repeat('c',64),0,repeat('a',64)); RAISE EXCEPTION 'invalid chain accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_releases VALUES (2,repeat('c',64),1,repeat('z',64)); RAISE EXCEPTION 'invalid parent accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (0,'b','added','approval-b',NULL,'{"id":"b","approvalRef":"approval-b"}'); RAISE EXCEPTION 'old release event accepted'; EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (1,'a','updated','approval-a','{"id":"a"}','{"id":"a","approvalRef":"approval-a"}'); RAISE EXCEPTION 'approval reused'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (1,'a','updated','-bad','{"id":"a"}','{"id":"a","approvalRef":"-bad"}'); RAISE EXCEPTION 'invalid approval accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (1,'a','updated','approval-b','{"id":"a"}','{}'); RAISE EXCEPTION 'missing event identity accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (1,'a','updated','approval-b','{"id":"a"}','{"id":"b","approvalRef":"approval-b"}'); RAISE EXCEPTION 'wrong event identity accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.rs_catalog_events VALUES (1,'missing','added','approval-b',NULL,'{"id":"missing","approvalRef":"approval-b"}'); RAISE EXCEPTION 'missing catalog item accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN UPDATE public.rs_catalog_releases SET digest=digest; RAISE EXCEPTION 'release mutation allowed'; EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN DELETE FROM public.rs_catalog_events; RAISE EXCEPTION 'event deletion allowed'; EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN TRUNCATE public.rs_catalog_events; RAISE EXCEPTION 'event truncate allowed'; EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
END;
$audit_fixture$;
INSERT INTO public.rs_catalog_events VALUES (1,'a','updated','approval-b','{"id":"a","approvalRef":"approval-a"}','{"id":"a","approvalRef":"approval-b"}');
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
 IF has_table_privilege('public.rs_catalog_releases','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege('public.rs_catalog_events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('public.rs_catalog_releases','SELECT,INSERT,UPDATE,REFERENCES') OR has_any_column_privilege('public.rs_catalog_events','SELECT,INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'audit privileges leaked'; END IF;
 BEGIN PERFORM 1 FROM public.rs_catalog_events; RAISE EXCEPTION 'audit read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.rs_public_catalog SET title='forbidden' WHERE id='a'; RAISE EXCEPTION 'write was allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.rs_public_catalog WHERE id='a'; RAISE EXCEPTION 'delete was allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT id,subject,title,published_at FROM public.rs_public_catalog WHERE false;
RESET ROLE;
ROLLBACK;
\echo PostgreSQL fixture schema, role permissions, publication filter, pagination and audit constraints passed.
