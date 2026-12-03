"""Prepare encrypted historical copies; prune only a locally decrypted/verified manifest."""
import hashlib,json,os,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
from backup_crypto import encrypt
BASE=Path('/var/backups/career-note')
def digest(data):return hashlib.sha256(data).hexdigest()
def path(name):
    p=(BASE/name).resolve()
    if p.parent!=BASE or p.name!=name:raise ValueError('Invalid backup path')
    return p
os.umask(0o077)
if sys.argv[1]=='prepare':
    public=Path('/etc/career-note-backup-public.pem').read_bytes();manifest=[]
    for source in sorted(BASE.glob('*.json')):
        raw=source.read_bytes();target=path(source.name+'.enc')
        if not target.exists():
            tmp=path(target.name+'.tmp');tmp.write_bytes(encrypt(raw,public));tmp.replace(target)
        cipher=target.read_bytes()
        target.with_suffix('.sha256').write_text(digest(cipher))
        manifest.append({'source':source.name,'encrypted':target.name,'plain_sha256':digest(raw),'encrypted_sha256':digest(cipher)})
    print(json.dumps(manifest))
elif sys.argv[1]=='prune-verified':
    manifest=json.load(sys.stdin)
    for item in manifest:
        source=path(item['source']);target=path(item['encrypted'])
        if not source.name.endswith('.json') or target.name!=source.name+'.enc':raise ValueError('Unexpected backup name')
        if digest(source.read_bytes())!=item['plain_sha256'] or digest(target.read_bytes())!=item['encrypted_sha256']:raise ValueError('Backup changed')
    for item in manifest:path(item['source']).unlink()
    print(json.dumps({'plaintext_removed':len(manifest),'encrypted_copies_retained':len(manifest)}))
else:raise ValueError('Unknown operation')
