-- =====================================================================
-- 08 · Ajustes a la auditoría detectados al probar la API (8 dic 2026)
--  * Los eventos de SOLICITUD que registra la API (fn_log_event) se guardan
--    con engine = 'api' (o 'graphql'), para distinguirlos de los cambios de
--    datos que registran los triggers (engine = 'postgresql').
--  * La descripción de los triggers dice "vía api" siempre que el cambio venga
--    de una solicitud (aunque el actor sea un visitante sin sesión).
-- Solo reemplaza dos funciones; no toca datos. Se puede ejecutar varias veces.
-- =====================================================================
BEGIN;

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

COMMIT;
