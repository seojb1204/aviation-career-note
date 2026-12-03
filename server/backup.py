"""Root-only daily logical data backup. No OAuth secrets or active sessions."""
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import psycopg
from psycopg import sql
from backup_crypto import encrypt

TABLES=['auth.users','auth.identities','public.career_departments','public.career_memberships',
        'public.career_drafts','public.career_criteria_versions','public.career_submissions',
        'public.career_changes','career_private.membership_audit','career_private.enrollment_settings','career_private.editing_drafts','career_private.staff_edit_audit','career_private.access_audit']
def main():
    os.umask(0o077)
    directory=Path('/var/backups/career-note')
    directory.mkdir(parents=True,exist_ok=True,mode=0o700)
    result={'format':1,'created_at':datetime.now(timezone.utc).isoformat(),'tables':{}}
    with psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=20) as conn:
        conn.execute('set transaction isolation level repeatable read read only')
        for table in TABLES:
            if table=='career_private.editing_drafts' and not conn.execute('select to_regclass(%s)',(table,)).fetchone()[0]:
                continue
            result['tables'][table]=conn.execute(sql.SQL("select coalesce(jsonb_agg(to_jsonb(t)),'[]') from {} t").format(sql.Identifier(*table.split('.')))).fetchone()[0]
    content=json.dumps(result,ensure_ascii=False,sort_keys=True).encode('utf-8')
    public_key=Path(os.environ.get('BACKUP_PUBLIC_KEY','/etc/career-note-backup-public.pem')).read_bytes()
    target=directory/(datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S')+'.json.enc')
    temporary=target.with_suffix('.tmp')
    if json.loads(content)!=result: raise RuntimeError('Backup verification failed')
    encrypted=encrypt(content,public_key)
    temporary.write_bytes(encrypted)
    if temporary.read_bytes()!=encrypted: raise RuntimeError('Backup write verification failed')
    temporary.replace(target)
    target.with_suffix('.sha256').write_text(hashlib.sha256(encrypted).hexdigest(),encoding='ascii')
    # No automatic deletions: operator can choose retention after observing size.
    print(json.dumps({'status':'encrypted_backup_written','bytes':len(encrypted),'tables':len(result['tables'])}))
if __name__=='__main__': main()
