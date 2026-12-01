"""One-time import into an EMPTY dedicated Neon database. Transactional, fail closed.

Input is a private JSON file with database_url and data. No secrets or PII printed.
Does not modify the source database. Repeating is intentionally rejected.
"""
import json
import sys
from pathlib import Path
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parent.parent
TABLES = [('users','auth.users'),('identities','auth.identities'),
          *[(name,'public.'+name) for name in ('career_departments','career_memberships','career_drafts','career_criteria_versions','career_submissions')],
          ('membership_audit','career_private.membership_audit')]

def normalize(value):
    if isinstance(value,dict): return {k:normalize(v) for k,v in value.items()}
    if isinstance(value,list): return [normalize(v) for v in value]
    if hasattr(value,'isoformat'): return value.isoformat()
    return value

def run(filename):
    source=json.loads(Path(filename).read_text(encoding='utf-8-sig'))
    with psycopg.connect(source['database_url'],row_factory=dict_row,connect_timeout=20) as conn:
        if conn.execute("select to_regclass('public.career_departments') as existing").fetchone()['existing']:
            raise RuntimeError('Target is not empty: refusing to overwrite')
        for path in ('server/bootstrap.sql','db/schema.sql','db/admin-roles.sql'):
            # Files carry BEGIN/COMMIT for manual use; retain one atomic import here.
            content=(ROOT/path).read_text(encoding='utf-8')
            content='\n'.join(line for line in content.splitlines() if line.strip().lower() not in ('begin;','commit;'))
            conn.execute(content)
        counts={}
        for key,qualified in TABLES:
            rows=source['data'][key]
            for row in rows:
                values=[Jsonb(v) if isinstance(v,(dict,list)) else v for v in row.values()]
                query=sql.SQL('insert into {} ({}) overriding system value values ({})').format(
                    sql.Identifier(*qualified.split('.')),sql.SQL(',').join(map(sql.Identifier,row)),sql.SQL(',').join(sql.Placeholder() for _ in row))
                conn.execute(query,values)
            count=conn.execute(sql.SQL('select count(*) as n from {}').format(sql.Identifier(*qualified.split('.')))).fetchone()['n']
            if count!=len(rows): raise RuntimeError('Row count mismatch: '+key)
            # Compare every imported column using PostgreSQL's type-aware JSON conversion.
            for row in rows:
                columns=list(row)
                query=sql.SQL('select count(*) as n from {} t where to_jsonb(t) @> %s::jsonb').format(sql.Identifier(*qualified.split('.')))
                # Timestamps have equivalent textual UTC spellings; compare via typed record instead.
                query=sql.SQL('select count(*) as n from {} t, jsonb_populate_record(null::{},%s) expected where {}').format(
                    sql.Identifier(*qualified.split('.')),sql.Identifier(*qualified.split('.')),
                    sql.SQL(' and ').join(sql.SQL('t.{} is not distinct from expected.{}').format(sql.Identifier(c),sql.Identifier(c)) for c in columns))
                if conn.execute(query,(Jsonb(row),)).fetchone()['n'] != 1: raise RuntimeError('Value mismatch: '+key)
            counts[key]=count
        conn.execute("select setval(pg_get_serial_sequence('public.career_criteria_versions','version_no'),greatest(coalesce(max(version_no),1),1),count(*)>0) from public.career_criteria_versions")
        for path in ('db/google-enrollment.sql','db/current-students.sql','db/change-log.sql'):
            content=(ROOT/path).read_text(encoding='utf-8')
            conn.execute('\n'.join(line for line in content.splitlines() if line.strip().lower() not in ('begin;','commit;')))
    print(json.dumps({'imported_and_compared':counts,'status':'committed'}))

if __name__=='__main__': run(sys.argv[1])
