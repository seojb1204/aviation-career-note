"""Run as root on career-note host after upload; never print credentials or rows."""
import os,secrets,shutil
from pathlib import Path
from urllib.parse import urlsplit,urlunsplit,quote
import psycopg
from psycopg import sql

def values(path):
    return dict(line.split('=',1) for line in path.read_text().splitlines() if line and not line.startswith('#') and '=' in line)

def main():
    os.umask(0o077)
    root=Path(__file__).resolve().parents[1]
    env=Path('/etc/career-note.env')
    saved=Path('/etc/career-note-security-rollback.env')
    if not saved.exists():shutil.copyfile(env,saved);saved.chmod(0o600)
    original=values(saved)
    owner_url=original['DATABASE_URL'].strip('"\'')
    with psycopg.connect(owner_url,connect_timeout=15) as conn:
        if not conn.execute("select to_regclass('career_private.access_audit')").fetchone()[0]:
            conn.execute((root/'db/access-audit.sql').read_text())
        if not conn.execute("select 1 from pg_roles where rolname='career_runtime'").fetchone():
            conn.execute((root/'server/least-privilege.sql').read_text())
        password=secrets.token_urlsafe(40)
        conn.execute(sql.SQL('alter role career_runtime password {}').format(sql.Literal(password)))
        version=conn.execute('show server_version_num').fetchone()[0]
    parts=urlsplit(owner_url)
    url=urlunsplit(parts._replace(netloc='career_runtime:'+quote(password,safe='')+'@'+parts.netloc.rsplit('@',1)[-1]))
    with psycopg.connect(url,connect_timeout=15) as conn:
        assert conn.execute('select current_user').fetchone()[0]=='career_runtime'
        assert conn.execute("select rolbypassrls or rolsuper or rolcreaterole from pg_roles where rolname=current_user").fetchone()[0] is False
        conn.execute('set local role authenticated')
        conn.execute("select set_config('request.jwt.claim.sub','',true)")
        conn.execute('select * from public.career_drafts limit 0')
    backup=Path('/etc/career-note-backup.env')
    backup.write_text('DATABASE_URL='+owner_url+'\n');backup.chmod(0o600)
    current=values(env);current['DATABASE_URL']=url
    temp=env.with_suffix('.security-tmp');temp.write_text('\n'.join(k+'='+v for k,v in current.items())+'\n');temp.chmod(0o600);temp.replace(env)
    print('runtime_role_verified; database_server_version='+version)

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('security_apply_failed:'+type(e).__name__)
        raise SystemExit(1)
