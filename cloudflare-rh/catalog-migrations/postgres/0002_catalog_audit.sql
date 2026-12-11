-- PostgreSQL 16 candidate migration for the isolated catalog database only.
-- Apply in one transaction as the dedicated migration owner, not the public reader.
CREATE TABLE IF NOT EXISTS public.rs_catalog_releases (
 version bigint PRIMARY KEY CHECK(version>=0),
 digest text COLLATE "C" NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 previous_version bigint,
 previous_digest text COLLATE "C",
 UNIQUE(version,digest),
 CHECK((version=0 AND previous_version IS NULL AND previous_digest IS NULL) OR
 (version>0 AND previous_version IS NOT NULL AND previous_digest IS NOT NULL AND previous_version=version-1 AND digest<>previous_digest)),
 FOREIGN KEY(previous_version,previous_digest) REFERENCES public.rs_catalog_releases(version,digest)
);
CREATE TABLE IF NOT EXISTS public.rs_catalog_events (
 version bigint NOT NULL REFERENCES public.rs_catalog_releases(version),
 id text COLLATE "C" NOT NULL REFERENCES public.rs_public_catalog(id),
 kind text NOT NULL CHECK(kind IN ('added','updated','withdrawn','restored')),
 approval_ref text COLLATE "C" CHECK(approval_ref ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,45}$'),
 previous_json jsonb CHECK(previous_json IS NULL OR
 (jsonb_typeof(previous_json)='object' AND jsonb_typeof(previous_json->'id') IS NOT DISTINCT FROM 'string' AND (previous_json->>'id') IS NOT DISTINCT FROM id)),
 next_json jsonb CHECK(next_json IS NULL OR
 (jsonb_typeof(next_json)='object' AND jsonb_typeof(next_json->'id') IS NOT DISTINCT FROM 'string' AND (next_json->>'id') IS NOT DISTINCT FROM id AND jsonb_typeof(next_json->'approvalRef') IS NOT DISTINCT FROM 'string' AND (next_json->>'approvalRef') IS NOT DISTINCT FROM approval_ref)),
 PRIMARY KEY(version,id), UNIQUE(id,approval_ref),
 CHECK((kind='added' AND previous_json IS NULL AND next_json IS NOT NULL AND approval_ref IS NOT NULL) OR
 (kind IN ('updated','restored') AND previous_json IS NOT NULL AND next_json IS NOT NULL AND approval_ref IS NOT NULL) OR
 (kind='withdrawn' AND previous_json IS NOT NULL AND next_json IS NULL AND approval_ref IS NULL))
);
CREATE OR REPLACE FUNCTION public.rs_catalog_reject_history_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $audit$
BEGIN
 RAISE EXCEPTION 'catalog history is append-only' USING ERRCODE='55000';
END;
$audit$;
CREATE OR REPLACE FUNCTION public.rs_catalog_event_latest_version()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $audit$
BEGIN
 IF NEW.version IS DISTINCT FROM (SELECT max(version) FROM public.rs_catalog_releases) THEN
  RAISE EXCEPTION 'event must target latest release' USING ERRCODE='55000';
 END IF;
 RETURN NEW;
END;
$audit$;
CREATE OR REPLACE TRIGGER rs_catalog_releases_immutable
 BEFORE UPDATE OR DELETE OR TRUNCATE ON public.rs_catalog_releases
 FOR EACH STATEMENT EXECUTE FUNCTION public.rs_catalog_reject_history_mutation();
CREATE OR REPLACE TRIGGER rs_catalog_events_immutable
 BEFORE UPDATE OR DELETE OR TRUNCATE ON public.rs_catalog_events
 FOR EACH STATEMENT EXECUTE FUNCTION public.rs_catalog_reject_history_mutation();
CREATE OR REPLACE TRIGGER rs_catalog_events_latest_version
 BEFORE INSERT ON public.rs_catalog_events
 FOR EACH ROW EXECUTE FUNCTION public.rs_catalog_event_latest_version();
REVOKE ALL ON public.rs_catalog_releases,public.rs_catalog_events FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rs_catalog_reject_history_mutation(),public.rs_catalog_event_latest_version() FROM PUBLIC;
