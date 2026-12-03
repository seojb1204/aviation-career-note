#!/usr/bin/env bash
# Run in AWS CloudShell after cost approval. Never prints access keys.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
test -f career-note-backup-public.pem
region=ap-northeast-2
account=$(aws sts get-caller-identity --query Account --output text)
bucket="career-note-backup-${account}-$(date +%Y%m%d%H%M%S)"
user="career-note-backup-$(date +%Y%m%d%H%M%S)"
aws s3api create-bucket --bucket "$bucket" --region "$region" --create-bucket-configuration LocationConstraint="$region" >/dev/null
aws s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-bucket-versioning --bucket "$bucket" --versioning-configuration Status=Enabled
printf '{"Version":"2012-10-17","Statement":[{"Effect":"Deny","Principal":"*","Action":"s3:*","Resource":["arn:aws:s3:::%s","arn:aws:s3:::%s/*"],"Condition":{"Bool":{"aws:SecureTransport":"false"}}}]}' "$bucket" "$bucket" > bucket-policy.json
aws s3api put-bucket-policy --bucket "$bucket" --policy file://bucket-policy.json
aws iam create-user --user-name "$user" >/dev/null
printf '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:PutObject","Resource":"arn:aws:s3:::%s/encrypted/*","Condition":{"StringEquals":{"s3:x-amz-server-side-encryption":"AES256"}}}]}' "$bucket" > upload-policy.json
aws iam put-user-policy --user-name "$user" --policy-name encrypted-backup-upload-only --policy-document file://upload-policy.json
aws iam create-access-key --user-name "$user" > access-key.private.json
export CAREER_BACKUP_BUCKET="$bucket"
python3 - <<'PY'
import json,os
from pathlib import Path
k=json.loads(Path('access-key.private.json').read_text())['AccessKey']
Path('uploader.private.json').write_text(json.dumps({'AWS_ACCESS_KEY_ID':k['AccessKeyId'],'AWS_SECRET_ACCESS_KEY':k['SecretAccessKey'],'AWS_DEFAULT_REGION':'ap-northeast-2','BACKUP_S3_BUCKET':os.environ['CAREER_BACKUP_BUCKET']},separators=(',',':')))
PY
openssl pkeyutl -encrypt -pubin -inkey career-note-backup-public.pem -in uploader.private.json -out career-note-uploader.enc -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -pkeyopt rsa_mgf1_md:sha256
rm -- access-key.private.json uploader.private.json
printf 'Created private bucket: %s\nUpload-only IAM user: %s\nDownload career-note-uploader.enc (encrypted; no raw key output).\n' "$bucket" "$user"
