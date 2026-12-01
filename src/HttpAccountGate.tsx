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
  return <main className="account-page"><div className="account-layout"><div className="account-hero" aria-hidden="true"><div className="account-hero-mark">C<span>·</span>N</div><div className="account-route"><i/><i/><i/></div><p>기록을 모아<br/>나의 길을 그리다.</p><span className="account-hero-caption">CAREER NOTE</span></div><section className="account-card"><div className="account-card-mark" aria-hidden="true">C<span>·</span>N</div><p className="account-eyebrow">CAREER NOTE</p><h1>커리어노트</h1><p className="account-lead">나의 경험을 한곳에</p>
    {(error || callbackError) && <p role="alert" className="error">{error || (callbackError==='not_ready'?'Google 로그인 연결 준비 중입니다.':callbackError==='account_link'?'기존 계정 연결 확인이 필요합니다. 담당자에게 문의해 주세요.':'Google 로그인에 실패했습니다. 다시 시도해 주세요.')}</p>}
    <a className="button primary full account-google" href="/auth/google">Google로 계속하기 <span aria-hidden="true">→</span></a>
    <button className="button account-demo" onClick={()=>setDemo(true)}>체험하기</button>
    <div className="account-footer"><details><summary>이용 안내</summary><UsageGuide/></details><button className="account-retry" onClick={()=>setAttempt(a=>a+1)}>연결 다시 확인</button></div>
  </section></div></main>;
}
