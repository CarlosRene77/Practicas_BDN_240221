-- =====================================================================
-- 04 · Auditoría SQL (reemplaza los 78 triggers de MySQL)
--
-- * fn_touch_last_update: equivalente a ON UPDATE CURRENT_TIMESTAMP.
-- * fn_set_audit_context: la API lo llama al inicio de cada transacción
--   para que los triggers sepan QUIÉN hizo el cambio (actor de negocio,
--   rol, request_id, IP, endpoint). Usa set_config(..., true): el valor
--   vive solo en esa transacción, así no se mezcla entre usuarios del pool.
-- * fn_audit_row: UN trigger genérico para las 25 tablas (todas menos
--   tb_logs). Guarda before/after en JSON con datos sensibles redactados.
-- * fn_log_event: la API registra READ, AUTH, errores y denegaciones
--   (eventos que no cambian datos) sin tener permiso INSERT en tb_logs.
-- * tb_logs es inmutable: no admite UPDATE ni DELETE.
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- last_update automático
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_touch_last_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.last_update := CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT table_name FROM information_schema.columns
           WHERE table_schema = 'public' AND column_name = 'last_update'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_touch ON %I', r.table_name, r.table_name);
    EXECUTE format('CREATE TRIGGER trg_%s_touch BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_touch_last_update()', r.table_name, r.table_name);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Contexto de auditoría por transacción
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_audit_context(
  p_request_id text,
  p_actor_id   integer,
  p_actor_role text,
  p_ip         text DEFAULT NULL,
  p_method     text DEFAULT NULL,
  p_endpoint   text DEFAULT NULL,
  p_source     text DEFAULT 'api',
  p_job_id     text DEFAULT NULL
) RETURNS void
LANGUAGE sql AS $$
  SELECT set_config('app.request_id', coalesce(p_request_id, ''), true),
         set_config('app.actor_id',   coalesce(p_actor_id::text, ''), true),
         set_config('app.actor_role', coalesce(p_actor_role, ''), true),
         set_config('app.ip',         coalesce(p_ip, ''), true),
         set_config('app.method',     coalesce(p_method, ''), true),
         set_config('app.endpoint',   coalesce(p_endpoint, ''), true),
         set_config('app.source',     coalesce(p_source, 'api'), true),
         set_config('app.job_id',     coalesce(p_job_id, ''), true);
$$;
COMMENT ON FUNCTION fn_set_audit_context IS
  'Llamar con SELECT fn_set_audit_context(...) dentro de la misma transacción antes de escribir.';

CREATE OR REPLACE FUNCTION fn_ctx(p_key text) RETURNS text
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.' || p_key, true), '') $$;

-- Quita campos sensibles antes de guardarlos en la bitácora
CREATE OR REPLACE FUNCTION fn_redact(p jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p IS NULL THEN NULL
         ELSE p - 'password_hash' - 'provider_method_ref' - 'token_version'
         END
$$;

-- ---------------------------------------------------------------------
-- Trigger genérico de auditoría de cambios
-- TG_ARGV = columnas de la llave primaria (para record_id)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_audit_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN fn_redact(to_jsonb(OLD)) END;
  v_new jsonb := CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN fn_redact(to_jsonb(NEW)) END;
  v_row jsonb := coalesce(v_new, v_old);
  v_rec text;
  v_op  text := CASE TG_OP WHEN 'INSERT' THEN 'CREATE' ELSE TG_OP END;
  v_before jsonb;
  v_after  jsonb;
  k text;
BEGIN
  SELECT string_agg(v_row ->> a, ':') INTO v_rec FROM unnest(TG_ARGV) AS a;

  IF TG_OP = 'UPDATE' THEN
    -- Solo los campos que cambiaron (evita bitácoras enormes)
    v_before := '{}'::jsonb; v_after := '{}'::jsonb;
    FOR k IN SELECT jsonb_object_keys(v_new) LOOP
      IF (v_old -> k) IS DISTINCT FROM (v_new -> k) AND k <> 'last_update' THEN
        v_before := v_before || jsonb_build_object(k, v_old -> k);
        v_after  := v_after  || jsonb_build_object(k, v_new -> k);
      END IF;
    END LOOP;
    IF v_after = '{}'::jsonb THEN RETURN NULL; END IF;  -- UPDATE sin cambios reales
  ELSE
    v_before := v_old; v_after := v_new;
  END IF;

  INSERT INTO tb_logs (request_id, job_id, engine, source, table_name, record_id, operation,
                       method, endpoint, actor_id, actor_role, db_user, ip,
                       before_data, after_data, outcome, description)
  VALUES (fn_ctx('request_id'), fn_ctx('job_id'), 'postgresql',
          CASE WHEN fn_ctx('source') IS NULL THEN 'trigger' ELSE fn_ctx('source') END,
          TG_TABLE_NAME, v_rec, v_op,
          fn_ctx('method'), fn_ctx('endpoint'),
          fn_ctx('actor_id')::integer,
          coalesce(fn_ctx('actor_role'), 'technical'),
          session_user, fn_ctx('ip')::inet,
          v_before, v_after, 'SUCCESS',
          format('%s %s en %s (registro %s)', v_op,
                 CASE WHEN fn_ctx('request_id') IS NULL THEN 'directo en BD' ELSE 'vía ' || coalesce(fn_ctx('source'),'api') END,
                 TG_TABLE_NAME, coalesce(v_rec, '?')));
  RETURN NULL;
END $$;

-- Un trigger AFTER INSERT/UPDATE/DELETE por tabla (25 tablas)
DO $$
DECLARE r record; v_pk text;
BEGIN
  FOR r IN SELECT c.oid, c.relname FROM pg_class c
           WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname <> 'tb_logs'
  LOOP
    SELECT string_agg(quote_literal(a.attname), ',' ORDER BY array_position(i.indkey, a.attnum))
      INTO v_pk
      FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
     WHERE i.indrelid = r.oid AND i.indisprimary;
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_audit ON %I', r.relname, r.relname);
    EXECUTE format('CREATE TRIGGER trg_%s_audit AFTER INSERT OR UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_audit_row(%s)', r.relname, r.relname, v_pk);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Eventos de la API que no cambian datos (READ, AUTH, DENIED, ERROR...)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_log_event(
  p_request_id  text,
  p_operation   text,
  p_outcome     text,
  p_table_name  text,
  p_description text,
  p_actor_id    integer DEFAULT NULL,
  p_actor_role  text    DEFAULT 'not_registered',
  p_record_id   text    DEFAULT NULL,
  p_method      text    DEFAULT NULL,
  p_endpoint    text    DEFAULT NULL,
  p_http_status integer DEFAULT NULL,
  p_ip          text    DEFAULT NULL,
  p_source      text    DEFAULT 'api',
  p_duration_ms integer DEFAULT NULL,
  p_job_id      text    DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO tb_logs (request_id, job_id, engine, source, table_name, record_id, operation,
                       method, endpoint, actor_id, actor_role, db_user, ip, outcome,
                       http_status, description, duration_ms, operation_status)
  VALUES (p_request_id, p_job_id, CASE WHEN p_source = 'graphql' THEN 'graphql' ELSE 'api' END, p_source, p_table_name, p_record_id, upper(p_operation),
          p_method, p_endpoint, p_actor_id, p_actor_role, session_user, nullif(p_ip,'')::inet, upper(p_outcome),
          p_http_status, left(p_description, 2000), p_duration_ms, upper(p_outcome) = 'SUCCESS')
  RETURNING event_id INTO v_id;
  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------
-- La bitácora no se edita ni se borra
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_logs_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tb_logs es de solo inserción: % no permitido', TG_OP;
END $$;

DROP TRIGGER IF EXISTS trg_tb_logs_immutable ON tb_logs;
CREATE TRIGGER trg_tb_logs_immutable BEFORE UPDATE OR DELETE ON tb_logs
  FOR EACH ROW EXECUTE FUNCTION fn_logs_immutable();
DROP TRIGGER IF EXISTS trg_tb_logs_no_truncate ON tb_logs;
CREATE TRIGGER trg_tb_logs_no_truncate BEFORE TRUNCATE ON tb_logs
  FOR EACH STATEMENT EXECUTE FUNCTION fn_logs_immutable();

COMMIT;
