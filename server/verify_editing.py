"""Real DB integration; schema and synthetic accounts rolled back, no personal output."""
import json,os,secrets,sys
from pathlib import Path
from uuid import uuid4
from contextlib import contextmanager
os.environ.setdefault('SESSION_SECRET',secrets.token_urlsafe(32))
if len(sys.argv)>1:
    os.environ['DATABASE_URL']=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))['database_url']
from fastapi.testclient import TestClient
from server import app as api

def main():
    original=api.connection
    with original() as conn:
        try:
            conn.execute(Path('server/editing-drafts.sql').read_text())
            dept=uuid4();conn.execute('insert into public.career_departments(id,name) values(%s,%s)',(dept,'isolated draft test'))
            users={};tokens={}
            for role in ['student','second','teacher','admin','inactive']:
                uid=uuid4();users[role]=uid;token=secrets.token_urlsafe(32);tokens[role]=token
                conn.execute('insert into auth.users(id,email) values(%s,%s)',(uid,str(uid)+'@example.invalid'))
                conn.execute('insert into public.career_memberships(user_id,department_id,role,active) values(%s,%s,%s,%s)',(uid,dept,role if role in ('teacher','admin') else 'student',role!='inactive'))
                conn.execute("insert into auth.sessions(token_hash,user_id,expires_at) values(%s,%s,now()+interval '1 hour')",(api.digest(token),uid))
            @contextmanager
            def transaction():
                with conn.transaction():
                    yield conn
                    conn.execute('reset role')
            api.connection=transaction
            client=TestClient(api.app,base_url=api.ORIGIN)
            headers={'origin':api.ORIGIN}
            def login(role):
                client.cookies.clear();client.cookies.set(api.COOKIE,tokens[role],domain='career-note.freeddns.org',path='/')
            assert client.get('/api/editing').status_code==401
            login('student');assert client.get('/api/editing').json()=={'payload':None,'version':0}
            payload={'base':{},'profile':{},'rows':[{'title':'unfinished'}],'confirmed':[],'paste':'','savedAt':'2026-12-01'}
            assert client.post('/api/editing',json={'payload':payload,'version':0},headers=headers).json()['version']==1
            assert client.post('/api/editing',json={'payload':{},'version':0},headers=headers).status_code==409
            assert client.get('/api/editing').json()['payload']==payload
            assert client.get('/api/editing?slot=single').json()['payload'] is None
            assert client.post('/api/editing',json={'payload':payload,'version':0,'slot':'single'},headers=headers).status_code==200
            assert client.post('/api/editing',json={'payload':None,'version':1},headers=headers).json()['version']==2
            assert client.get('/api/editing').json()=={'payload':None,'version':2}
            assert client.get('/api/editing?slot=single').json()['payload']==payload
            login('second');assert client.get('/api/editing').json()['payload'] is None
            for role in ['teacher','admin','inactive']:
                login(role)
                assert client.get('/api/editing').status_code==403
                assert client.post('/api/editing',json={'payload':payload,'version':0},headers=headers).status_code==403
            for role in ['teacher','admin']:
                login(role);assert client.get('/api/students').status_code==200
                assert client.get('/api/workspace').status_code==200
            print(json.dumps({'status':'passed','checks':['anonymous rejected','own draft','CAS conflict','independent slots','clear tombstone','other student isolated','teacher/admin cannot read private draft','inactive denied','teacher/admin latest records'],'transaction':'rolled back'}))
        finally:
            conn.rollback();api.connection=original
if __name__=='__main__':main()
