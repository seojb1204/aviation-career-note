import {useEffect,useState} from 'react';
import App from './App';
import {createHttpBackend,LoginRequired} from './httpBackend';
import type {Workspace} from './backend';
import './style.css';
import UsageGuide from './UsageGuide';
const backend=createHttpBackend();
export default function HttpAccountGate() {
  const [workspace,setWorkspace]=useState<Workspace|null>(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [demo,setDemo]=useState(false);
  useEffect(()=>{let active=true;setBusy(true);setWorkspace(null);setError('');
    backend.load().then(w=>{if(active)setWorkspace(w);}).catch(e=>{if(active && !(e instanceof LoginRequired))setError(e.message);})
      .finally(()=>{if(active)setBusy(false);});return ()=>{active=false;};
  },[attempt]);
  if(busy)return <main className="account-page"><p role="status">내 기록과 접근 권한 확인 중…</p></main>;
  if(workspace)return <App key={workspace.userId+':'+attempt} remote={{backend,workspace,onRefresh:()=>setAttempt(a=>a+1)}}/>;
  if(demo)return <><div className="demo-return"><button className="button" onClick={()=>setDemo(false)}>로그인 화면</button></div><App/></>;
  const callbackError=new URLSearchParams(location.search).get('login_error');
  return <main className="account-page"><section className="account-card"><h1>커리어노트</h1>
    {(error || callbackError) && <p role="alert" className="error">{error || (callbackError==='not_ready'?'Google 로그인 연결 준비 중입니다.':callbackError==='account_link'?'기존 계정 연결 확인이 필요합니다. 담당자에게 문의해 주세요.':'Google 로그인에 실패했습니다. 다시 시도해 주세요.')}</p>}
    <a className="button primary full" href="/auth/google">Google로 계속하기</a>
    <button className="button" onClick={()=>setAttempt(a=>a+1)}>연결 다시 확인</button>{' '}
    <button className="button" onClick={()=>setDemo(true)}>체험하기</button>
    <details><summary>이용 안내</summary><UsageGuide/></details>
  </section></main>;
}
