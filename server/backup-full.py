"""Full PostgreSQL dump including schema, constraints, policies and grants, encrypted in memory."""
import hashlib,json,os,subprocess
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlsplit,unquote,parse_qs
from backup_crypto import encrypt

os.umask(0o077)
url=urlsplit(os.environ['DATABASE_URL']);options=parse_qs(url.query)
env={**os.environ,'PGHOST':url.hostname,'PGPORT':str(url.port or 5432),'PGUSER':unquote(url.username or ''),'PGPASSWORD':unquote(url.password or ''),'PGDATABASE':url.path.lstrip('/'),'PGSSLMODE':options.get('sslmode',['require'])[0],'PGCHANNELBINDING':options.get('channel_binding',['prefer'])[0]}
result=subprocess.run(['pg_dump','--format=custom','--no-owner','--exclude-table-data=auth.sessions'],env=env,capture_output=True)
if result.returncode:raise RuntimeError('Full backup failed; check database connectivity and pg_dump version')
data=encrypt(result.stdout,Path('/etc/career-note-backup-public.pem').read_bytes())
path=Path('/var/backups/career-note')/(datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S')+'.dump.enc')
temp=path.with_suffix('.tmp');temp.write_bytes(data);temp.replace(path)
path.with_suffix('.sha256').write_text(hashlib.sha256(data).hexdigest())
print(json.dumps({'status':'encrypted_full_dump_written','bytes':len(data)}))
