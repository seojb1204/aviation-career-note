import { useEffect, useState } from 'react';
import type { Backend, Change } from './backend';
const labels = {added:'기록 추가', edited:'기록 수정', deleted:'기록 삭제', profile:'기본 정보·미경험 항목 변경'};
export default function ChangeHistory({backend, owner}: {backend?: Pick<Backend,'listChanges'>; owner: string}) {
  const [rows,setRows] = useState<Change[]>([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [more,setMore] = useState(false);
  useEffect(() => {
    let active = true;
    setRows([]); setError(''); setMore(false);
    if (!backend?.listChanges) return;
    setBusy(true);
    backend.listChanges(owner).then(data => {if(active) {setRows(data);setMore(data.length===50);}})
      .catch(e => {if(active) setError(e.message);}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  }, [backend,owner]);
  if(!backend?.listChanges) return null;
  return <details className="panel"><summary>변경 이력</summary>
    {error && <p role="alert">{error}</p>}
    {!busy && !error && !rows.length && <p>기록된 변경이 없습니다.</p>}
    <ul>{rows.map(row=><li key={row.id}>{new Date(row.changed_at).toLocaleString('ko-KR')} · {labels[row.kind]}</li>)}</ul>
    {busy && <p role="status">불러오는 중…</p>}
    {more && <button className="button" disabled={busy} onClick={async()=>{
      setBusy(true);setError('');
      try {const data=await backend.listChanges!(owner,rows.at(-1)?.id);setRows(old=>[...old,...data]);setMore(data.length===50);}
      catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}>이전 변경 더 보기</button>}
  </details>;
}
