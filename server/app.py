"""Same-origin API. Google claims are verified by Authlib; SQL retains existing RLS.

Never accept a user ID or role from a session cookie or a request body.
"""
import hashlib
import os
import secrets
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from authlib.integrations.starlette_client import OAuth
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

ORIGIN = os.environ.get('PUBLIC_ORIGIN', 'https://career-note.freeddns.org').rstrip('/')
COOKIE = '__Host-career_session'
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=[ORIGIN.split('://')[1], '127.0.0.1', 'localhost', 'testserver'])
app.add_middleware(SessionMiddleware, secret_key=os.environ['SESSION_SECRET'],
                   session_cookie='__Host-career_oauth', https_only=True, same_site='lax', max_age=600)
oauth = OAuth()
oauth.register('google', client_id=os.environ.get('GOOGLE_CLIENT_ID'),
               client_secret=os.environ.get('GOOGLE_CLIENT_SECRET'),
               server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
               client_kwargs={'scope':'openid email profile', 'code_challenge_method':'S256'})

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

@contextmanager
def connection():
    # Short-lived connections let Neon suspend when genuinely idle.
    with psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=12,
                         row_factory=dict_row) as conn:
        conn.execute("set local statement_timeout='15s'")
        yield conn

def identity(conn, request):
    token = request.cookies.get(COOKIE, '')
    if not token or len(token) > 200:
        raise HTTPException(401, 'login_required')
    row = conn.execute('select user_id from auth.sessions where token_hash=%s and expires_at>now()', (digest(token),)).fetchone()
    if not row:
        raise HTTPException(401, 'login_required')
    return row['user_id']

def user_role(conn, uid):
    conn.execute('set local role authenticated')
    conn.execute("select set_config('request.jwt.claim.sub',%s,true)", (str(uid),))

def audit(conn, kind, owners):
    conn.execute('select public.career_record_access(%s,%s::uuid[])', (kind,list(dict.fromkeys(owners))))

@contextmanager
def authorized(request):
    token = request.cookies.get(COOKIE, '')
    if not token or len(token)>200:
        raise HTTPException(401,'login_required')
    with connection() as conn:
        uid = identity(conn, request)
        user_role(conn, uid)
        yield conn, uid

@app.middleware('http')
async def protections(request, call_next):
    if request.method not in ('GET', 'HEAD', 'OPTIONS'):
        if request.headers.get('origin') != ORIGIN:
            return JSONResponse({'detail':'origin_rejected'}, status_code=403)
        if request.headers.get('content-type','').split(';')[0] != 'application/json':
            return JSONResponse({'detail':'json_required'}, status_code=415)
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'no-referrer'
    return response

@app.exception_handler(psycopg.Error)
async def database_error(request, exc):
    # Never expose SQL, connection strings or student values.
    allowed = ('revision_conflict','criteria_conflict','membership_conflict','not_authorized',
               'invalid_career','invalid_ongoing','invalid_metrics','protected_account',
               'invalid_member_change','profile_required','criteria_required','draft_required',
               'request_id_conflict','invalid_consent')
    reason = next((s for s in allowed if s in str(exc)), 'database_unavailable')
    status = 409 if reason.endswith('_conflict') else 403 if exc.sqlstate=='42501' else 400 if reason!='database_unavailable' else 503
    return JSONResponse({'message':reason, 'code':exc.sqlstate},status_code=status)

@app.get('/api/health')
def health():
    return {'status':'ok'}

@app.get('/auth/google')
async def google_login(request: Request):
    if not os.environ.get('GOOGLE_CLIENT_ID') or not os.environ.get('GOOGLE_CLIENT_SECRET'):
        return RedirectResponse('/?login_error=not_ready', status_code=303)
    return await oauth.google.authorize_redirect(request, ORIGIN+'/auth/google/callback')

@app.get('/auth/google/callback')
async def google_callback(request: Request):
    try:
        token = await oauth.google.authorize_access_token(request)
        info = token['userinfo']
        if info.get('email_verified') is not True or not info.get('sub') or not info.get('email'):
            raise ValueError('unverified')
    except Exception:
        request.session.clear()
        return RedirectResponse('/?login_error=google', status_code=303)
    with connection() as conn:
        # Serialize first login by Google's immutable subject, not editable email.
        conn.execute('select pg_advisory_xact_lock(hashtextextended(%s,0))', (info['sub'],))
        row = conn.execute("select user_id from auth.identities where provider='google' and provider_id=%s", (info['sub'],)).fetchone()
        if row:
            uid = row['user_id']
        else:
            # Do not auto-link an existing account by matching email alone.
            existing = conn.execute('select id from auth.users where lower(email)=lower(%s)', (info['email'],)).fetchone()
            if existing:
                request.session.clear()
                return RedirectResponse('/?login_error=account_link', status_code=303)
            uid = conn.execute('insert into auth.users(email,email_confirmed_at) values(%s,now()) returning id', (info['email'],)).fetchone()['id']
            conn.execute("insert into auth.identities(user_id,provider,provider_id) values(%s,'google',%s)", (uid,info['sub']))
        user_role(conn, uid)
        conn.execute('select public.career_enroll_google_student()')
        member = conn.execute('select active from public.career_memberships where user_id=%s', (uid,)).fetchone()
        if not member or not member['active']:
            raise HTTPException(403,'inactive_account')
        conn.execute('reset role')
        session = secrets.token_urlsafe(32)
        conn.execute('delete from auth.sessions where expires_at<=now()')
        old = request.cookies.get(COOKIE)
        if old: conn.execute('delete from auth.sessions where token_hash=%s',(digest(old),))
        conn.execute('insert into auth.sessions(token_hash,user_id,expires_at) values(%s,%s,%s)',
                     (digest(session),uid,datetime.now(timezone.utc)+timedelta(days=7)))
    request.session.clear()
    response = RedirectResponse('/', status_code=303)
    response.set_cookie(COOKIE,session,secure=True,httponly=True,samesite='lax',max_age=604800,path='/')
    return response

@app.post('/api/logout')
def logout(request: Request):
    token=request.cookies.get(COOKIE,'')
    if token:
        with connection() as conn:
            conn.execute('delete from auth.sessions where token_hash=%s', (digest(token),))
    response = JSONResponse({'ok':True})
    response.delete_cookie(COOKIE, path='/',secure=True,httponly=True,samesite='lax')
    return response

@app.get('/api/workspace')
def workspace(request: Request):
    with authorized(request) as (conn,uid):
        member = conn.execute('select * from public.career_memberships where user_id=%s and active',(uid,)).fetchone()
        if not member: raise HTTPException(403,'inactive_account')
        draft = conn.execute('select career,revision,updated_at from public.career_drafts where owner_id=%s',(uid,)).fetchone()
        criteria = conn.execute('select criteria from public.career_criteria_versions where department_id=%s order by version_no desc limit 1',(member['department_id'],)).fetchone()
        snapshots = conn.execute('select id,owner_id,request_id,semester,career,criteria,consent_at,submitted_at from public.career_submissions order by id limit 50').fetchall()
        audit(conn,'snapshots_read',[s['owner_id'] for s in snapshots])
        return {'role':member['role'],'userId':uid,'departmentId':member['department_id'],
                'draft':draft,'criteria':criteria['criteria'] if criteria else None,'snapshots':snapshots,
                'snapshotAfter':snapshots[-1]['id'] if len(snapshots)==50 else None}

@app.get('/api/snapshots')
def snapshots_page(request: Request, after: UUID):
    with authorized(request) as (conn,uid):
        rows=conn.execute('select id,owner_id,request_id,semester,career,criteria,consent_at,submitted_at from public.career_submissions where id>%s order by id limit 50',(after,)).fetchall()
        audit(conn,'snapshots_read',[r['owner_id'] for r in rows])
        return {'snapshots':rows,'snapshotAfter':rows[-1]['id'] if len(rows)==50 else None}

@app.get('/api/students')
def students(request: Request, after: UUID | None=None):
    with authorized(request) as (conn,uid):
        rows=conn.execute('select * from public.career_list_current_students(%s)',(after,)).fetchall()
        audit(conn,'students_read',[r['owner_id'] for r in rows])
        return rows

@app.post('/api/export-request')
def export_request(request: Request, body: dict):
    owners=body.get('owners')
    if body.get('format') not in ('excel','word','pdf') or not isinstance(owners,list) or not 1<=len(owners)<=1000:
        raise HTTPException(400,'invalid_export')
    try: owners=[UUID(x) for x in owners]
    except (ValueError,TypeError,AttributeError): raise HTTPException(400,'invalid_export')
    with authorized(request) as (conn,uid):
        audit(conn,'export_'+body['format'],owners)
    return {'ok':True}

@app.get('/api/members')
def members(request: Request, after: UUID | None=None):
    with authorized(request) as (conn,uid):
        return conn.execute('select * from public.career_list_members(%s)',(after,)).fetchall()

@app.post('/api/students/{owner}')
def save_student(request: Request, owner: UUID, body: dict):
    # owner is the target, never the actor; the session and SQL establish staff authority.
    with authorized(request) as (conn,uid):
        return conn.execute('select public.career_save_student(%s,%s,%s) as result',
                            (owner,Jsonb(body.get('career')),body.get('revision'))).fetchone()['result']

@app.get('/api/changes/{owner}')
def changes(request: Request, owner: UUID, before: int | None=None):
    with authorized(request) as (conn,uid):
        rows=conn.execute('select * from public.career_changes where owner_id=%s and (%s::bigint is null or id<%s) order by id desc limit 50',(owner,before,before)).fetchall()
        if rows: audit(conn,'changes_read',[owner])
        return rows

@app.post('/api/save')
def save(request: Request, body: dict):
    with authorized(request) as (conn,uid):
        row = conn.execute('select public.career_save_draft(%s,%s) as result', (Jsonb(body.get('career')),body.get('revision'))).fetchone()
        saved = conn.execute('select updated_at from public.career_drafts where owner_id=%s',(uid,)).fetchone()
        return {**row['result'],'updated_at':saved['updated_at']}

@app.post('/api/criteria')
def criteria(request: Request, body: dict):
    with authorized(request) as (conn,uid):
        conn.execute('select public.career_publish_criteria(%s,%s)',(Jsonb(body.get('metrics')),body.get('expectedId')))
        return {'ok':True}

@app.post('/api/member')
def member(request: Request, body: dict):
    with authorized(request) as (conn,uid):
        conn.execute('select public.career_update_member(%s,%s,%s,%s)',(body.get('userId'),body.get('role'),body.get('active'),body.get('version')))
        return {'ok':True}

@app.post('/api/submit')
def submit(request: Request, body: dict):
    with authorized(request) as (conn,uid):
        conn.execute('select public.career_submit_snapshot(%s,%s,%s,%s,%s)',(body.get('semester'),body.get('consent'),body.get('requestId'),body.get('revision'),body.get('criteriaId')))
        return {'ok':True}


@contextmanager
def editing_authorized(request):
    if not request.cookies.get(COOKIE): raise HTTPException(401, 'login_required')
    with connection() as conn:
        uid = identity(conn, request)
        member = conn.execute('select role from public.career_memberships where user_id=%s and active', (uid,)).fetchone()
        if not member or member['role'] != 'student': raise HTTPException(403, 'not_authorized')
        # API identity is the only source of owner_id. Serialize concurrent draft writes.
        conn.execute('select pg_advisory_xact_lock(hashtextextended(%s,1))', (str(uid),))
        yield conn, uid

@app.get('/api/editing')
def get_editing(request: Request, slot: str="bulk"):
    if slot not in ("bulk","single"): raise HTTPException(400,"invalid_slot")
    with editing_authorized(request) as (conn, uid):
        row = conn.execute('select payload,version from career_private.editing_drafts where owner_id=%s and slot=%s', (uid,slot)).fetchone()
        return row or {'payload':None,'version':0}

@app.post('/api/editing')
def put_editing(request: Request, body: dict):
    import json
    slot=body.get('slot','bulk')
    if slot not in ('bulk','single'): raise HTTPException(400,'invalid_slot')
    payload=body.get('payload')
    if payload is not None and (not isinstance(payload,dict) or len(json.dumps(payload).encode())>1000000): raise HTTPException(400,'invalid_draft')
    with editing_authorized(request) as (conn, uid):
        row=conn.execute('select version from career_private.editing_drafts where owner_id=%s and slot=%s',(uid,slot)).fetchone()
        version=row['version'] if row else 0
        if type(body.get('version')) is not int or body['version']!=version: raise HTTPException(409,'editing_conflict')
        # Retain version tombstone on clear to prevent stale clients resurrecting drafts.
        conn.execute('insert into career_private.editing_drafts(owner_id,slot,payload,version) values(%s,%s,%s,%s) on conflict(owner_id,slot) do update set payload=excluded.payload,version=excluded.version,updated_at=now()', (uid,slot,Jsonb(payload),version+1))
        return {'version':version+1}
