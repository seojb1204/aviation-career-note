import { entryValue } from "./domain";
import {GraduationCap,BriefcaseBusiness,Award,Languages,Globe,HeartHandshake,Activity,Trophy,BookOpen} from 'lucide-react';
import {categories,format,type Career,type Entry} from './domain';
export default function CareerCards({career,onSelect,onMore}:{career:Career;onSelect:(e:Entry)=>void;onMore:(title:string,entries:Entry[])=>void}) {
  const groups=[
    {title:'고등학교',icon:GraduationCap,entries:career.entries.filter(e=>e.category==='education'&&e.subtype==='고등학교')},
    {title:'대학교',icon:GraduationCap,entries:career.entries.filter(e=>e.category==='education'&&e.subtype!=='고등학교')},
    ...(['career','certificate','language','activity','overseas','volunteer','award','training'] as const).map((key,i)=>({title:key==='career'?'경력·인턴':categories[key].label,icon:[BriefcaseBusiness,Award,Languages,Activity,Globe,HeartHandshake,Trophy,BookOpen][i],entries:career.entries.filter(e=>e.category===key)}))
  ];
  return <section className="career-cards" aria-label="분야별 커리어 기록">{groups.filter((g,i)=>i<8||g.entries.length).map(g=>{
    const rows=[...g.entries].sort((a,b)=>b.start.localeCompare(a.start)); const Icon=g.icon;
    return <article className="career-card" key={g.title}><header><h3><Icon size={21}/>{g.title}{rows.length>0&&<span> · {rows.length}건</span>}</h3>{rows.length>2&&<button className="text-button" onClick={()=>onMore(g.title,rows)} aria-label={`${g.title} 더보기`}>더보기</button>}</header>
      {rows.length===0?<p className="muted">등록된 기록 없음</p>:rows.slice(0,2).map(e=><button key={e.id} className="career-card-record" onClick={()=>onSelect(e)}><strong>{e.title}{entryValue(e)!==null&&!e.title.includes(String(entryValue(e)))&&<span> · {format(entryValue(e))}{e.category==='education'?` / ${e.scale||4.5}`:e.category==='language'?'점':e.category==='volunteer'||e.category==='training'?'시간':''}</span>}</strong><span>{e.organization&&e.organization!==e.title&&`${e.organization} · `}{e.start}{!categories[e.category].point&&` ~ ${e.ongoing?'현재':e.end}`}</span></button>)}
    </article>;
  })}</section>;
}
