"""Incremental legacy import. Dry-run by default, private backups, no credentials/PII in output.

Uses immutable Google subjects, preserves existing roles and target-only edits, and
refuses conflicting changes. Target writes are locked and committed atomically.
No source writes, no session/password import, no privilege changes.
"""
import argparse
import hashlib
import json
from pathlib import Path
from datetime import datetime, timezone
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

TABLES={'users':'auth.users','identities':'auth.identities',**{x:'public.'+x for x in
 ('career_departments','career_memberships','career_drafts','career_criteria_versions','career_submissions')}}

def normalized(data):
    return json.loads(json.dumps(data,default=str))

def draft_action(base,source,target):
    if target is None:return 'insert'
    if source['career']==target['career']:return 'same'
    if base and base['career']==target['career']:return 'source_only_changed'
    if base and base['career']==source['career']:return 'target_only_changed'
    raise RuntimeError('draft_conflict: preserve both copies for explicit resolution')

def run(source_path,config_path,backup_path,apply=False):
    source=json.loads(Path(source_path).read_text(encoding='utf-8-sig'))
    config=json.loads(Path(config_path).read_text(encoding='utf-8-sig'))
    baseline=config['data']
    counts={};expected_drafts={};user_map={}
    with psycopg.connect(config['database_url'],row_factory=dict_row,connect_timeout=20) as conn:
        try:
            conn.execute("set local lock_timeout='10s'")
            conn.execute(sql.SQL('lock table {} in share row exclusive mode').format(
                sql.SQL(',').join(sql.Identifier(*t.split('.')) for t in TABLES.values())))
            target={k:normalized(conn.execute(sql.SQL('select * from {}').format(sql.Identifier(*t.split('.')))).fetchall()) for k,t in TABLES.items()}
            backup=json.dumps({'created_at':datetime.now(timezone.utc).isoformat(),'tables':target},ensure_ascii=False,sort_keys=True)
            # Never overwrite a previous backup; it is the inverse-operation reference.
            p=Path(backup_path)
            with p.open('x',encoding='utf-8') as f:f.write(backup)
            assert json.loads(p.read_text(encoding='utf-8'))['tables']==target
            p.with_suffix(p.suffix+'.sha256').write_text(hashlib.sha256(backup.encode()).hexdigest())
            def insert(key,row):
                table=TABLES[key]
                query=sql.SQL('insert into {} ({}) overriding system value values ({})').format(sql.Identifier(*table.split('.')),sql.SQL(',').join(map(sql.Identifier,row)),sql.SQL(',').join(sql.Placeholder() for _ in row))
                conn.execute(query,[Jsonb(v) if isinstance(v,(dict,list)) else v for v in row.values()])
                counts[key+'_inserted']=counts.get(key+'_inserted',0)+1
            def exact(key,row):
                table=sql.Identifier(*TABLES[key].split('.'))
                query=sql.SQL('select count(*) n from {} t,jsonb_populate_record(null::{},%s) e where {}').format(table,table,sql.SQL(' and ').join(sql.SQL('t.{} is not distinct from e.{}').format(sql.Identifier(c),sql.Identifier(c)) for c in row))
                if conn.execute(query,(Jsonb(row),)).fetchone()['n']!=1:raise RuntimeError('content_mismatch: '+key)
            tu={u['id']:u for u in target['users']}
            identities={(i['provider'],i['provider_id']):i['user_id'] for i in target['identities']}
            for u in source['users']:
                links=[i for i in source['identities'] if i['user_id']==u['id']]
                candidates={identities[(i['provider'],i['provider_id'])] for i in links if (i['provider'],i['provider_id']) in identities}
                if len(candidates)>1:raise RuntimeError('identity_conflict')
                uid=next(iter(candidates),u['id']);user_map[u['id']]=uid
                if uid not in tu:
                    if any(x['email'].lower()==u['email'].lower() for x in tu.values()):raise RuntimeError('email_only_match_requires_review')
                    row={**u,'id':uid};insert('users',row);tu[uid]=row
                elif not candidates and uid==u['id'] and tu[uid]['email'].lower()!=u['email'].lower():raise RuntimeError('uuid_account_conflict')
            for i in source['identities']:
                row={**i,'user_id':user_map[i['user_id']]};key=(i['provider'],i['provider_id'])
                if key not in identities:insert('identities',row)
                exact('identities',row)
            for key,idkey in [('career_departments','id'),('career_memberships','user_id'),('career_criteria_versions','id')]:
                existing={r[idkey]:r for r in target[key]}
                for original in source[key]:
                    row=dict(original)
                    for field in ['user_id','created_by']:
                        if row.get(field):row[field]=user_map[row[field]]
                    if row[idkey] not in existing:insert(key,row)
                    elif key=='career_memberships':
                        old=existing[row[idkey]]
                        if any(row[k]!=old[k] for k in ['department_id','role','active']):raise RuntimeError('membership_conflict')
                    else:exact(key,row)
            previous={r['owner_id']:r for r in baseline['career_drafts']}
            current={r['owner_id']:r for r in target['career_drafts']}
            for original in source['career_drafts']:
                row={**original,'owner_id':user_map[original['owner_id']]};uid=row['owner_id'];old=current.get(uid)
                action=draft_action(previous.get(original['owner_id']),row,old)
                counts['draft_'+action]=counts.get('draft_'+action,0)+1
                if action=='insert':insert('career_drafts',row)
                elif action=='source_only_changed':
                    row['revision']=max(row['revision'],old['revision'])+1
                    conn.execute('update public.career_drafts set career=%s,revision=%s,updated_at=%s where owner_id=%s',(Jsonb(row['career']),row['revision'],row['updated_at'],uid))
                expected_drafts[uid]=old['career'] if action=='target_only_changed' else row['career']
            existing={r['id'] for r in target['career_submissions']}
            for original in source['career_submissions']:
                row={**original,'owner_id':user_map[original['owner_id']]}
                if row['id'] not in existing:insert('career_submissions',row)
                exact('career_submissions',row)
            # Verify login resolution, every copied draft, actual RLS student access,
            # and existing administrator/teacher access without manufacturing sessions.
            for uid,career in expected_drafts.items():
                got=conn.execute('select career from public.career_drafts where owner_id=%s',(uid,)).fetchone()
                if not got or got['career']!=career:raise RuntimeError('draft_verification_failed')
            membership={r['user_id']:r for r in normalized(conn.execute('select * from public.career_memberships').fetchall())}
            student_checks=0;staff_checks=0
            for uid in set(user_map.values()):
                m=membership.get(uid)
                if not m or not m['active']:continue
                conn.execute('set local role authenticated')
                conn.execute("select set_config('request.jwt.claim.sub',%s,true)",(uid,))
                conn.execute('select public.career_enroll_google_student()')
                own=conn.execute('select owner_id from public.career_drafts').fetchall()
                if any(str(r['owner_id'])!=uid for r in own):raise RuntimeError('cross_student_draft_leak')
                snapshots=conn.execute('select owner_id from public.career_submissions').fetchall()
                if m['role']=='student':
                    if uid in expected_drafts and len(own)!=1:raise RuntimeError('student_cannot_read_draft')
                    if any(str(r['owner_id'])!=uid for r in snapshots):raise RuntimeError('cross_student_snapshot_leak')
                    student_checks+=1
                else:
                    visible=conn.execute('select * from public.career_list_current_students(null)').fetchall()
                    expected={x for x,mm in membership.items() if mm['role']=='student' and mm['active'] and mm['department_id']==m['department_id'] and x in expected_drafts}
                    if not expected.issubset({str(r['owner_id']) for r in visible}):raise RuntimeError('staff_missing_students')
                    expected_snapshots=sum(1 for r in source['career_submissions'] if r['department_id']==m['department_id'])
                    if len(snapshots)<expected_snapshots:raise RuntimeError('staff_missing_snapshots')
                    staff_checks+=1
                conn.execute('reset role')
            totals={k:conn.execute(sql.SQL('select count(*) n from {}').format(sql.Identifier(*t.split('.')))).fetchone()['n'] for k,t in TABLES.items()}
            if apply:conn.commit()
            else:conn.rollback()
            result={'status':'committed' if apply else 'dry_run_rolled_back','changes':counts,'totals':totals,'student_access_checks':student_checks,'staff_access_checks':staff_checks,'google_links_verified':len(source['identities']),'source_exported_at':source['exported_at']}
            print(json.dumps(result));return result
        except Exception:
            conn.rollback();raise

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('config');p.add_argument('backup');p.add_argument('--apply',action='store_true');a=p.parse_args()
    run(a.source,a.config,a.backup,a.apply)
