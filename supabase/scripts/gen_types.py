#!/usr/bin/env python3
"""Génère src/integrations/supabase/types.ts depuis une base PostgreSQL (format « supabase gen types »).

Sert tant que la Supabase CLI n'est pas disponible. Sur un vrai projet, préférer :
  supabase gen types typescript --project-id <id> > src/integrations/supabase/types.ts

Usage : python3 supabase/scripts/gen_types.py <dbname> [host] [port] [user] > src/integrations/supabase/types.ts
"""
import json, subprocess, sys, pathlib

db = sys.argv[1]
host = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
port = sys.argv[3] if len(sys.argv) > 3 else "5544"
user = sys.argv[4] if len(sys.argv) > 4 else "postgres"


def q(sql):
    out = subprocess.run(
        ["psql", "-h", host, "-p", port, "-U", user, "-d", db, "-At", "-c", f"select coalesce(json_agg(_q), '[]'::json) from ({sql}) _q"],
        capture_output=True, text=True, check=True).stdout
    return json.loads(out)


SCALAR = {"text": "string", "varchar": "string", "bpchar": "string", "uuid": "string", "date": "string",
          "timestamptz": "string", "timestamp": "string", "time": "string", "citext": "string",
          "int2": "number", "int4": "number", "int8": "number", "float4": "number", "float8": "number",
          "numeric": "number", "bool": "boolean", "jsonb": "Json", "json": "Json"}

enums = {}
for r in q("select t.typname as name, e.enumlabel as label from pg_type t join pg_enum e on e.enumtypid=t.oid "
           "join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' order by t.typname, e.enumsortorder"):
    enums.setdefault(r["name"], []).append(r["label"])


def ts(udt):
    if udt.startswith("_"):
        return ts(udt[1:]) + "[]"
    if udt in enums:
        return f'Database["public"]["Enums"]["{udt}"]'
    return SCALAR.get(udt, "unknown")


cols = q("""select c.table_name as t, c.column_name as name, c.udt_name as udt, c.is_nullable = 'YES' as nullable,
  (c.column_default is not null or c.is_identity = 'YES') as has_default, tb.table_type as kind
  from information_schema.columns c join information_schema.tables tb on tb.table_schema=c.table_schema and tb.table_name=c.table_name
  where c.table_schema='public' order by c.table_name, c.ordinal_position""")
tables = {}
for c in cols:
    tables.setdefault(c["t"], {"kind": c["kind"], "cols": []})["cols"].append(c)

fks = q("""select con.conname as name, rel.relname as t, ref.relname as ref,
  (select json_agg(a.attname order by k.ord) from unnest(con.conkey) with ordinality k(att, ord) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.att) as cols,
  (select json_agg(a.attname order by k.ord) from unnest(con.confkey) with ordinality k(att, ord) join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.att) as refcols,
  exists (select 1 from pg_index i where i.indrelid=con.conrelid and i.indisunique and i.indpred is null
          and (select array_agg(x order by x) from unnest(i.indkey::int2[]) x) = (select array_agg(x order by x) from unnest(con.conkey) x)) as one
  from pg_constraint con join pg_class rel on rel.oid=con.conrelid join pg_class ref on ref.oid=con.confrelid
  join pg_namespace n on n.oid=rel.relnamespace where con.contype='f' and n.nspname='public' order by rel.relname, con.conname""")
rels = {}
for f in fks:
    rels.setdefault(f["t"], []).append(f)

funcs = q("""select p.proname as name, p.proargnames as names, p.proargmodes as modes,
  p.proallargtypes::oid[] as allargs, p.proargtypes::oid[] as inargs, p.pronargdefaults as ndef,
  p.proretset as retset, format_type(p.prorettype, null) as ret, p.prorettype = 'trigger'::regtype as is_trigger,
  (select json_agg(format_type(o, null)) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) o) as types
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind='f' and has_function_privilege('authenticated', p.oid, 'execute')
  order by p.proname""")

FMT = {"uuid": "string", "text": "string", "boolean": "boolean", "integer": "number", "bigint": "number",
       "numeric": "number", "date": "string", "timestamp with time zone": "string", "jsonb": "Json",
       "void": "undefined", "smallint": "number", "double precision": "number"}


def fts(t):
    if t.endswith("[]"):
        return fts(t[:-2]) + "[]"
    if t in enums:
        return f'Database["public"]["Enums"]["{t}"]'
    return FMT.get(t, "unknown")


def q_(n):
    return n if n.replace("_", "a").isalnum() and not n[0].isdigit() else json.dumps(n)


# Colonnes NOT NULL sans valeur par défaut, mais remplies par un déclencheur AVANT la vérification :
# elles sont facultatives à l'insertion (voir migration 0004).
TRIGGER_FILLED = {("rent_payments", "lease_id"), ("rent_payments", "tenant_id"),
                  ("rent_invoices", "tenant_id"), ("rent_invoices", "unit_id")}

out = []
w = out.append
w("export type Json =\n  | string\n  | number\n  | boolean\n  | null\n  | { [key: string]: Json | undefined }\n  | Json[]\n")
w("export type Database = {\n  // Allows to automatically instantiate createClient with right options\n"
  "  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)\n"
  "  __InternalSupabase: {\n    PostgrestVersion: \"14.18\"\n  }\n  public: {\n    Tables: {")
for name in sorted(n for n, v in tables.items() if v["kind"] == "BASE TABLE"):
    cs = tables[name]["cols"]
    def block(label, mode):
        w(f"        {label}: {{")
        for c in sorted(cs, key=lambda x: x["name"]):
            t = ts(c["udt"])
            if mode == "row":
                w(f"          {q_(c['name'])}: {t}{' | null' if c['nullable'] else ''}")
            else:
                opt = mode == "update" or c["nullable"] or c["has_default"] or (name, c["name"]) in TRIGGER_FILLED
                w(f"          {q_(c['name'])}{'?' if opt else ''}: {t}{' | null' if c['nullable'] else ''}")
        w("        }")
    w(f"      {name}: {{")
    block("Row", "row"); block("Insert", "insert"); block("Update", "update")
    rs = rels.get(name, [])
    if rs:
        w("        Relationships: [")
        for r in rs:
            w("          {")
            w(f'            foreignKeyName: "{r["name"]}"')
            w(f"            columns: {json.dumps(r['cols'])}")
            w(f"            isOneToOne: {'true' if r['one'] else 'false'}")
            w(f'            referencedRelation: "{r["ref"]}"')
            w(f"            referencedColumns: {json.dumps(r['refcols'])}")
            w("          },")
        w("        ]")
    else:
        w("        Relationships: []")
    w("      }")
w("    }\n    Views: {")
vs = sorted(n for n, v in tables.items() if v["kind"] == "VIEW")
if not vs:
    w("      [_ in never]: never")
for name in vs:
    w(f"      {name}: {{\n        Row: {{")
    for c in sorted(tables[name]["cols"], key=lambda x: x["name"]):
        w(f"          {q_(c['name'])}: {ts(c['udt'])} | null")
    w("        }\n        Relationships: []\n      }")
w("    }\n    Functions: {")
for f in funcs:
    if f["is_trigger"]:
        continue
    names = f["names"] or []
    modes = f["modes"] or []
    types = f["types"] or []
    args, outs = [], []
    nin = 0
    for i, t in enumerate(types):
        m = modes[i] if i < len(modes) else "i"
        n = names[i] if i < len(names) else f"arg{i}"
        if m in ("i", "v", "b"):
            args.append((n, t)); nin += 1
        else:
            outs.append((n, t))
    ndef = f["ndef"]
    parts = []
    for i, (n, t) in enumerate(args):
        opt = i >= nin - ndef
        parts.append(f"{q_(n)}{'?' if opt else ''}: {fts(t)}")
    argsts = "{ " + "; ".join(sorted(parts)) + " }" if parts else "never"
    if outs:
        row = "{ " + "; ".join(f"{q_(n)}: {fts(t)}" for n, t in outs) + " }"
        ret = row + "[]"
    else:
        ret = fts(f["ret"]) + ("[]" if f["retset"] else "")
    w(f"      {f['name']}: {{ Args: {argsts}; Returns: {ret} }}")
w("    }\n    Enums: {")
if not enums:
    w("      [_ in never]: never")
for n in sorted(enums):
    w(f"      {n}: " + " | ".join(json.dumps(x) for x in enums[n]))
w("    }\n    CompositeTypes: {\n      [_ in never]: never\n    }\n  }\n}\n")
w(pathlib.Path(__file__).with_name("types_footer.ts.txt").read_text().rstrip("\n"))
w("\nexport const Constants = {\n  public: {\n    Enums: {")
for n in sorted(enums):
    w(f"      {n}: {json.dumps(enums[n])},")
w("    },\n  },\n} as const")
print("\n".join(out))
