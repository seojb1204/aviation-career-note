import os
os.environ.setdefault('SESSION_SECRET','test-secret-for-local-tests-only-32-chars')
from contextlib import contextmanager
from fastapi.testclient import TestClient
from server import app as module

client=TestClient(module.app,base_url='https://career-note.freeddns.org')

def test_missing_google_config_returns_to_login(monkeypatch):
    monkeypatch.delenv('GOOGLE_CLIENT_SECRET',raising=False)
    response=client.get('/auth/google',follow_redirects=False)
    assert response.status_code==303
    assert response.headers['location']=='/?login_error=not_ready'

def test_health_does_not_connect_to_database(monkeypatch):
    def fail(): raise AssertionError('unexpected database')
    monkeypatch.setattr(module,'connection',fail)
    response=client.get('/api/health')
    assert response.status_code==200
    assert response.headers['cache-control']=='no-store'

def test_cross_origin_write_rejected_before_database():
    for origin in (None,'https://attacker.example','null'):
        headers={'origin':origin} if origin else {}
        assert client.post('/api/save',json={},headers=headers).status_code==403
        assert client.post('/api/students/20000000-0000-4000-8000-000000000010',json={},headers=headers).status_code==403

def test_staff_edit_target_cannot_set_actor(monkeypatch):
    from uuid import UUID
    calls=[]
    class Conn:
        def execute(self,query,params):
            calls.append((query,params));return self
        def fetchone(self):return {'result':{'revision':3,'updated_at':'2026-12-01T00:00:00Z'}}
    @contextmanager
    def session(request):yield Conn(),'real-teacher-session-id'
    monkeypatch.setattr(module,'authorized',session)
    target='20000000-0000-4000-8000-000000000010'
    response=client.post('/api/students/'+target,json={'career':{},'revision':2,'actor':'forged-admin','role':'admin'},headers={'Origin':module.ORIGIN})
    assert response.status_code==200
    assert calls[0][1][0]==UUID(target)
    assert calls[0][1][2]==2
    assert len(calls[0][1])==3

def test_non_json_rejected():
    assert client.post('/api/save',content='x',headers={'Origin':module.ORIGIN,'Content-Type':'text/plain'}).status_code==415

def test_missing_session_cannot_choose_identity(monkeypatch):
    def fake(): raise AssertionError('Anonymous landing must not wake database')
    monkeypatch.setattr(module,'connection',fake)
    response=client.get('/api/workspace?userId=admin',headers={'X-User-Id':'admin'})
    assert response.status_code==401

def test_session_cookie_is_not_a_user_identifier():
    class Conn:
        def execute(self,query,params):
            assert 'expires_at>now()' in query
            assert params[0] != 'student-id'
            return self
        def fetchone(self): return None
    class Request: cookies={module.COOKIE:'student-id'}
    import pytest
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as failure: module.identity(Conn(),Request())
    assert failure.value.status_code==401

def test_failed_oauth_has_no_session(monkeypatch):
    async def fail(request): raise ValueError('invalid state or token')
    monkeypatch.setattr(module.oauth.google,'authorize_access_token',fail)
    response=client.get('/auth/google/callback?code=bad&state=bad',follow_redirects=False)
    assert response.status_code==303
    assert response.headers['location']=='/?login_error=google'
    assert module.COOKIE not in response.cookies

def test_invalid_export_requests_rejected_before_database(monkeypatch):
    def fail(request): raise AssertionError('Invalid request must not reach database')
    monkeypatch.setattr(module,'authorized',fail)
    for body in ({'format':'exe','owners':['fake']},{'format':'pdf','owners':[]},{'format':'pdf','owners':['not-a-uuid']},{'format':'pdf','owners':['20000000-0000-4000-8000-000000000001']*1001}):
        assert client.post('/api/export-request',json=body,headers={'Origin':module.ORIGIN}).status_code==400

def test_export_audit_failure_does_not_report_success(monkeypatch):
    from fastapi import HTTPException
    @contextmanager
    def authorized(request):yield object(),'real-session-owner'
    def audit(*args):raise HTTPException(403,'not_authorized')
    monkeypatch.setattr(module,'authorized',authorized)
    monkeypatch.setattr(module,'audit',audit)
    response=client.post('/api/export-request',json={'format':'excel','owners':['20000000-0000-4000-8000-000000000001'],'actor':'forged'},headers={'Origin':module.ORIGIN})
    assert response.status_code==403
