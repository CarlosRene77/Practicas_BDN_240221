"""Convierte los INSERT de un mysqldump (db_test) a bloques COPY de PostgreSQL.
Uso: python3 -I convert_data.py <dump_mysql.sql> <salida.sql>
"""
import re, sys, hashlib

SRC, OUT = sys.argv[1], sys.argv[2]
DROP_TABLES = {"tb_buyer_orders"}
RENAME_COLS = {
    ("tbb_orders", "key"): "order_key",
    ("tb_users", "password"): "password_hash",
    ("tbd_products_users_providers", "avalaible_date"): "available_date",
    ("tb_logs", "operation_date"): "occurred_at",
}
SKIP_COLS = {("tbd_order_items", "subtotal")}  # columna generada

_GOOD = "áéíóúÁÉÍÓÚñÑüÜ¿¡°–—“”‘’"
_MOJIBAKE = {}
_ENCS = ("cp850", "cp437", "cp1252", "latin-1")
for _ch in _GOOD:
    _b = _ch.encode("utf-8")
    for _e1 in _ENCS:
        for _e2 in _ENCS:
            try:
                _bad = _b[:1].decode(_e1) + _b[1:].decode(_e2)
            except UnicodeDecodeError:
                continue
            if _bad != _ch:
                _MOJIBAKE[_bad] = _ch

def fix_text(s):
    """Repara texto con doble codificación (p.ej. 'M├®xico', 'MÃ©xico')."""
    if any(m in s for m in ("├", "Ã", "â€", "┬", "┤", "Â")):
        for bad, good in sorted(_MOJIBAKE.items(), key=lambda kv: -len(kv[0])):
            s = s.replace(bad, good)
    return s

def parse_values(s, i):
    """Itera tuplas de un VALUES (...),(...);  devuelve listas de valores Python."""
    n = len(s)
    rows = []
    while i < n:
        while s[i] in " ,\r\n":
            i += 1
        if s[i] == ";":
            break
        assert s[i] == "(", s[i:i+40]
        i += 1
        row = []
        while True:
            c = s[i]
            if c == "'" or s.startswith("_binary '", i):
                binary = c == "_"
                if binary:
                    i += 8
                i += 1
                buf = []
                while True:
                    c = s[i]
                    if c == "\\":
                        nx = s[i+1]
                        buf.append({"0": "\0", "n": "\n", "r": "\r", "t": "\t", "Z": "\x1a"}.get(nx, nx))
                        i += 2
                    elif c == "'":
                        if s[i+1] == "'":
                            buf.append("'"); i += 2
                        else:
                            i += 1; break
                    else:
                        buf.append(c); i += 1
                v = "".join(buf)
                row.append(("bin", v) if binary else v)
            else:
                j = i
                while s[j] not in ",)":
                    j += 1
                tok = s[i:j].strip()
                row.append(None if tok == "NULL" else ("num", tok))
                i = j
            if s[i] == ",":
                i += 1
            elif s[i] == ")":
                i += 1
                break
        rows.append(row)
    return rows

def copy_escape(v):
    return (v.replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n").replace("\r", "\\r"))

dump = open(SRC, encoding="utf-8", errors="strict").read()

# columnas por tabla, en el orden del CREATE TABLE de MySQL
cols = {}
for m in re.finditer(r"CREATE TABLE `(\w+)` \((.*?)\n\) ENGINE", dump, re.S):
    cols[m.group(1)] = [re.match(r"\s*`(\w+)`", l).group(1)
                        for l in m.group(2).split("\n") if re.match(r"\s*`\w+`", l)]

stats = {}
with open(OUT, "w", encoding="utf-8") as out:
    out.write("-- Datos migrados desde MySQL db_test (generado por convert_data.py)\n")
    out.write("SET client_encoding = 'UTF8';\nSET session_replication_role = replica; -- no dispara triggers durante la carga\n\n")
    for m in re.finditer(r"^INSERT INTO `(\w+)` (?:\(([^)]*)\) )?VALUES ", dump, re.M):
        t = m.group(1)
        if t in DROP_TABLES:
            continue
        src_cols = [c.strip(" `") for c in m.group(2).split(",")] if m.group(2) else cols[t]
        keep = [k for k, c in enumerate(src_cols) if (t, c) not in SKIP_COLS]
        new_cols = [RENAME_COLS.get((t, src_cols[k]), src_cols[k].lower()) for k in keep]
        extra = []
        if t == "tb_users":
            extra = ["password_scheme"]
        if t == "tb_logs":
            extra = ["engine", "source"]
        rows = parse_values(dump, m.end())
        out.write(f"COPY {t} ({', '.join(new_cols + extra)}) FROM stdin;\n")
        for row in rows:
            vals = []
            for k in keep:
                v, col = row[k], src_cols[k]
                if v is None:
                    vals.append("\\N"); continue
                if isinstance(v, tuple) and v[0] == "bin":
                    vals.append("t" if v[1] not in ("", "\0") else "f"); continue
                if isinstance(v, tuple):
                    v = v[1]
                    if col == "is_default":
                        v = "t" if v != "0" else "f"
                    vals.append(v); continue
                if v.startswith("0000-00-00"):
                    vals.append("\\N"); continue  # fecha cero de MySQL -> NULL
                v = fix_text(v)
                if t == "tb_logs" and col == "operation":
                    v = v.upper()
                if t == "tb_logs" and col == "operation_date":
                    v = v + " America/Mexico_City"
                if t == "tbd_user_payment_methods" and col == "provider_method_ref":
                    v = "tok_" + hashlib.sha256(v.encode()).hexdigest()[:24]
                vals.append(copy_escape(v))
            if t == "tb_users":
                ph = row[src_cols.index("password")]
                vals.append("legacy_sha256_bcrypt" if len(ph) == 64 else "legacy_md5_bcrypt")
            if t == "tb_logs":
                vals += ["mysql", "migration"]
            out.write("\t".join(vals) + "\n")
        out.write("\\.\n\n")
        stats[t] = stats.get(t, 0) + len(rows)
    out.write("SET session_replication_role = origin;\n")

for t in sorted(stats):
    print(f"{t:32s} {stats[t]}")
