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
            dump=sys.stdin.buffer.read()
            listing=subprocess.run(['pg_restore','--list'],input=dump,capture_output=True,check=True).stdout.decode()
            # Provider-owned DEFAULT ACLs cannot be recreated by an application role.
            # Keep all application ACLs, policies, constraints and data.
            provider_roles={'cloud_admin','postgres','neon_superuser'}
            lines=listing.splitlines()
            skipped=[line for line in lines if ' DEFAULT ACL ' in line and line.split()[-1] in provider_roles]
            fd=os.memfd_create('career-restore-toc')
            try:
                os.write(fd,('\n'.join(line for line in lines if line not in skipped)+'\n').encode())
                os.lseek(fd,0,0)
                result=subprocess.run(['pg_restore','--exit-on-error','--no-owner','--use-list','/proc/self/fd/'+str(fd),'--dbname',name],env=env,input=dump,capture_output=True,pass_fds=(fd,))
            finally:os.close(fd)
            if result.returncode:
                error=result.stderr.decode(errors='replace').lower()
                kinds=[s for s in ['already exists','permission denied','unsupported version','unrecognized configuration parameter','transaction_timeout','role','does not exist','connection','schema','extension','syntax error'] if s in error]
                print(json.dumps({'restore_error_categories':kinds}))
                import re
                for line in error.splitlines():
                    if 'error:' in line and ('permission denied' in line or 'must be owner' in line):
                        print('restore_permission_error:'+re.sub(r'"[^"\n]*"|\x27[^\x27\n]*\x27','[identifier]',line)[:240])
                raise RuntimeError('restore_failed')
            with psycopg.connect(url,dbname=name) as restored:
                assert restored.execute('select count(*) from auth.sessions').fetchone()[0]==0
                rls=restored.execute("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'career_%' and c.relkind='r' and c.relrowsecurity").fetchone()[0]
                assert rls>=6
                assert restored.execute("select to_regprocedure('public.career_record_access(text,uuid[])') is not null").fetchone()[0]
                checks=restored.execute("select has_schema_privilege('authenticated','public','usage'),has_schema_privilege('authenticated','auth','usage'),has_table_privilege('authenticated','public.career_drafts','select')").fetchone()
                print(json.dumps({'restored_permissions':dict(zip(['public_schema','auth_schema','draft_select'],checks))}))
                restored.execute('set local role authenticated')
                # Owner connections may default row_security=off; evaluate real RLS,
                # rather than PostgreSQL's fail-on-filtered-query backup setting.
                restored.execute('set local row_security=on')
                restored.execute("select set_config('request.jwt.claim.sub','',true)")
                assert restored.execute('select count(*) from public.career_drafts').fetchone()[0]==0
                assert restored.execute("select has_function_privilege('authenticated','public.career_record_access(text,uuid[])','execute')").fetchone()[0]
                print(json.dumps({'status':'application_database_restore_verified','provider_default_acls_skipped':len(skipped),'rls_tables':rls,'active_sessions_restored':False,'anonymous_drafts_visible':False}))
        finally:
            owner.execute(sql.SQL('drop database {} with (force)').format(sql.Identifier(name)))
            print('disposable_restore_database_removed')

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('restore_drill_failed:'+type(e).__name__)
        if getattr(e,'sqlstate',None)=='42501':
            import re
            print('permission_reason:'+re.sub(r'"[^"\n]*"|\x27[^\x27\n]*\x27','[identifier]',e.diag.message_primary))
        raise SystemExit(1)
