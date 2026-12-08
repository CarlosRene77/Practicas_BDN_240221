-- =====================================================================
-- 03 · Ajustes después de cargar los datos
--   1) Revalida todas las llaves foráneas (la carga se hizo sin triggers).
--   2) Ajusta los contadores IDENTITY al último ID cargado.
--   3) Cifra las contraseñas heredadas con bcrypt (pgcrypto).
--   4) Asigna el rol de negocio inicial a los usuarios existentes.
-- Tiempo aproximado: 10-12 minutos (el paso 3 es lento a propósito:
-- bcrypt con costo 10 para 10 240 usuarios).
-- =====================================================================

-- 1) Llaves foráneas: se eliminan y se vuelven a crear para que PostgreSQL
--    compruebe cada fila. Si alguna falla, el script se detiene.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS def
           FROM pg_constraint
           WHERE contype = 'f' AND connamespace = 'public'::regnamespace
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', r.tbl, r.conname, r.def);
  END LOOP;
  RAISE NOTICE 'Integridad referencial verificada en todas las llaves foráneas.';
END $$;

-- 2) Contadores IDENTITY
DO $$
DECLARE r record; v_max bigint;
BEGIN
  FOR r IN SELECT table_name, column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND is_identity = 'YES'
  LOOP
    EXECUTE format('SELECT COALESCE(MAX(%I), 0) FROM %I', r.column_name, r.table_name) INTO v_max;
    PERFORM setval(pg_get_serial_sequence(r.table_name, r.column_name), GREATEST(v_max, 1), v_max > 0);
  END LOOP;
END $$;

-- 3) Contraseñas: el hash MD5/SHA-256 heredado se envuelve con bcrypt.
--    La API valida con bcrypt(md5(contraseña)) y, al primer login correcto,
--    guarda bcrypt(contraseña) y cambia password_scheme a 'bcrypt'.
UPDATE tb_users
   SET password_hash = crypt(lower(password_hash), gen_salt('bf', 10))
 WHERE password_scheme LIKE 'legacy%'
   AND password_hash !~ '^\$2[aby]\$';

-- 4) Rol de negocio inicial
UPDATE tb_users SET role = 'seller'
 WHERE id IN (SELECT user_id FROM tbd_products_users_providers
              UNION SELECT seller_id FROM tb_seller_orders);
UPDATE tb_users SET role = 'buyer'
 WHERE role = 'common'
   AND id IN (SELECT user_id FROM tbb_orders UNION SELECT user_id FROM tb_carts);

-- Resumen
SELECT role, count(*) AS usuarios FROM tb_users GROUP BY role ORDER BY role;
