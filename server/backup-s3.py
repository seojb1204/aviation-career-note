"""Upload encrypted objects only. Missing S3 configuration is a visible failure."""
import hashlib,json,os
from pathlib import Path
import boto3

def main():
    bucket=os.environ.get('BACKUP_S3_BUCKET')
    if not bucket:raise RuntimeError('S3 backup destination is not configured')
    client=boto3.client('s3',region_name=os.environ.get('AWS_DEFAULT_REGION','ap-northeast-2'))
    directory=Path('/var/backups/career-note')
    uploaded=0
    for path in sorted(directory.glob('*.enc')):
        marker=path.with_suffix(path.suffix+'.uploaded')
        if marker.exists():continue
        content=path.read_bytes()
        if json.loads(content).get('format')!='career-note-encrypted-v1':raise ValueError('Not an encrypted backup')
        digest=hashlib.sha256(content).hexdigest()
        client.put_object(Bucket=bucket,Key='encrypted/'+path.name,Body=content,ServerSideEncryption='AES256',Metadata={'sha256':digest},IfNoneMatch='*')
        marker.write_text(digest);uploaded+=1
    print(json.dumps({'status':'s3_upload_completed','objects':uploaded}))

if __name__=='__main__':
    try:main()
    except Exception as e:
        print(json.dumps({'status':'s3_upload_failed','type':type(e).__name__}))
        raise SystemExit(1)
