"""Real PostgreSQL/API integration check; all synthetic fixtures ROLLBACK."""
import json
import os
import secrets
import sys
from pathlib import Path
from contextlib import contextmanager
from uuid import uuid4
os.environ.setdefault('SESSION_SECRET',secrets.token_urlsafe(32))
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb
from server import app as api

def main():
    config=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
    os.environ['DATABASE_URL']=config['database_url']
    original=api.connection
    with original() as conn:
        try:
            dept,other,student,teacher,outsider=[uuid4() for _ in range(5)]
            for d in (dept,other): conn.execute('insert into public.career_departments(id,name) values(%s,%s)',(d,'isolated integration test'))
            sessions={}
            for uid,role,d in ((student,'student',dept),(teacher,'teacher',dept),(outsider,'teacher',other)):
                conn.execute('insert into auth.users(id,email) values(%s,%s)',(uid,str(uid)+'@example.invalid'))
                conn.execute('insert into public.career_memberships(user_id,department_id,role) values(%s,%s,%s)',(uid,d,role))
                token=secrets.token_urlsafe(32);sessions[uid]=token
                conn.execute("insert into auth.sessions(token_hash,user_id,expires_at) values(%s,%s,now()+interval '1 hour')",(api.digest(token),uid))
            @contextmanager
            def fixture_connection():
                with conn.transaction():
                    yield conn
                    conn.execute('reset role')
            api.connection=fixture_connection
            client=TestClient(api.app,base_url=api.ORIGIN)
            def login(uid):
                client.cookies.clear()
                client.cookies.set(api.COOKIE,sessions[uid],domain='career-note.freeddns.org',path='/')
            career={'profile':dict(name='테스트',studentId='test',department='test',grade='1',email='',phone=''),'entries':[],'confirmed':[]}
            login(student)
            initial=client.get('/api/workspace')
            assert initial.status_code==200,initial.text
            assert client.get('/api/students').status_code==403
            response=client.post('/api/save',json={'career':career,'revision':0},headers={'Origin':api.ORIGIN})
            assert response.status_code==200, response.text
            assert response.json()['revision']==1
            assert client.post('/api/save',json={'career':career,'revision':0},headers={'Origin':api.ORIGIN}).status_code==409
            career['entries']=[{'id':'exam','category':'language','title':'TOEIC','organization':'','start':'2026-11-01','end':'','ongoing':False,'value':800,'scale':None,'subtype':'TOEIC','description':''}]
            response=client.post('/api/save',json={'career':career,'revision':1},headers={'Origin':api.ORIGIN})
            assert response.status_code==200,response.text
            login(teacher)
            assert client.get('/api/students').json()[0]['career']['entries'][0]['value']==800
            assert client.get('/api/changes/'+str(student)).json()[0]['kind']=='added'
            login(outsider)
            assert client.get('/api/students').json()==[]
            assert client.get('/api/changes/'+str(student)).json()==[]
            login(student)
            career['entries'][0]['value']=1000
            assert client.post('/api/save',json={'career':career,'revision':2},headers={'Origin':api.ORIGIN}).status_code==400
            career['entries']=[]
            assert client.post('/api/save',json={'career':career,'revision':2},headers={'Origin':api.ORIGIN}).status_code==200
            login(teacher)
            assert client.get('/api/students').json()[0]['career']['entries']==[]
            assert client.get('/api/changes/'+str(student)).json()[0]['kind']=='deleted'
            conn.execute('reset role')
            conn.execute('update public.career_memberships set active=false where user_id=%s',(teacher,))
            assert client.get('/api/students').status_code==403
            assert client.get('/api/changes/'+str(student)).json()==[]
            print('PASS: real Neon API save/read/delete/conflict/validation/department isolation/inactive access; synthetic fixtures rolled back')
        finally:
            api.connection=original
            conn.rollback()

if __name__=='__main__':main()
