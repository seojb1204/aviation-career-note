"""Restore stdin custom dump to a new disposable DB; never target the production DB."""
import os,sys,json,subprocess,secrets
from pathlib import Path
from urllib.parse import urlsplit,unquote,parse_qs
import psycopg
from psycopg import sql

def main():
    values=dict(x.split('=',1) for x in Path('/etc/career-note-backup.env').read_text().splitlines() if '=' in x)
    url=values['DATABASE_URL'];parts=urlsplit(url);options=parse_qs(parts.query)
    name='career_restore_check_'+secrets.token_hex(6)
    assert name.startswith('career_restore_check_') and name!=parts.path.lstrip('/')
    env={**os.environ,'PGHOST':parts.hostname,'PGPORT':str(parts.port or 5432),'PGUSER':unquote(parts.username),'PGPASSWORD':unquote(parts.password),'PGDATABASE':name,'PGSSLMODE':options.get('sslmode',['require'])[0]}
    with psycopg.connect(url,autocommit=True) as owner:
        owner.execute(sql.SQL('create database {} template template0').format(sql.Identifier(name)))
        try:
            result=subprocess.run(['pg_restore','--exit-on-error','--no-owner','--dbname',name],env=env,input=sys.stdin.buffer.read(),capture_output=True)
            if result.returncode:
                error=result.stderr.decode(errors='replace').lower()
                kinds=[s for s in ['already exists','permission denied','unsupported version','unrecognized configuration parameter','transaction_timeout','role','does not exist','connection','schema','extension','syntax error'] if s in error]
                print(json.dumps({'restore_error_categories':kinds}))
                raise RuntimeError('restore_failed')
            with psycopg.connect(url,dbname=name) as restored:
                assert restored.execute('select count(*) from auth.sessions').fetchone()[0]==0
                rls=restored.execute("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'career_%' and c.relkind='r' and c.relrowsecurity").fetchone()[0]
                assert rls>=6
                assert restored.execute("select to_regprocedure('public.career_record_access(text,uuid[])') is not null").fetchone()[0]
                restored.execute('set local role authenticated')
                restored.execute("select set_config('request.jwt.claim.sub','',true)")
                assert restored.execute('select count(*) from public.career_drafts').fetchone()[0]==0
                print(json.dumps({'status':'full_restore_verified','rls_tables':rls,'active_sessions_restored':False,'anonymous_drafts_visible':False}))
        finally:
            owner.execute(sql.SQL('drop database {} with (force)').format(sql.Identifier(name)))
            print('disposable_restore_database_removed')

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('restore_drill_failed:'+type(e).__name__)
        raise SystemExit(1)
