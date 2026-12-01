import {useState} from 'react';
import {Timeline,Radar} from './Charts';
import type {Career,Criteria} from './domain';

/** Same charts as the student dashboard, without editing callbacks. */
export default function StudentCareerView({career,criteria}:{career:Career;criteria:Criteria}){
 const [mode,setMode]=useState<'target'|'accepted'>('target');
 return <div className="student-career-view">
  <section className="panel"><div className="panel-head"><h2>커리어 흐름</h2></div><Timeline career={career}/></section>
  <section className="panel"><div className="panel-head"><h2>취업 준비 현황</h2><div className="segmented" aria-label="비교 기준"><button className={mode==='target'?'active':''} onClick={()=>setMode('target')}>교수자 목표</button><button className={mode==='accepted'?'active':''} onClick={()=>setMode('accepted')}>합격자 평균</button></div></div><Radar career={career} criteria={criteria} mode={mode}/></section>
 </div>;
}
