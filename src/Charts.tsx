import { useState, useEffect, useRef } from "react";
import { GraduationCap, BriefcaseBusiness, Award, Languages, Globe, HeartHandshake, Activity, Trophy, BookOpen, Maximize2, X } from 'lucide-react';
import { actual, achievement, categories, format, today, type Career, type Criteria, type Entry } from './domain';
import {careerFlow,flowColors} from './careerFlow';
const flowIcons={education:GraduationCap,career:BriefcaseBusiness,certificate:Award,language:Languages,overseas:Globe,volunteer:HeartHandshake,activity:Activity,award:Trophy,training:BookOpen};
export function Timeline({career,onSelect}:{career:Career;onSelect?:(e:Entry)=>void}) {
  const [filter,setFilter]=useState('all');
  const [period,setPeriod]=useState('all');
  const [expanded,setExpanded]=useState(false);
  const [page,setPage]=useState<number|null>(null);
  const scroll=useRef<HTMLDivElement>(null);
  const asOf=career.asOf||today();
  const cutoff=period==='all'?'':`${Number(asOf.slice(0,4))-Number(period)+1}-01-01`;
  const visible=career.entries.filter(e=>(filter==='all'||e.category===filter)&&(!cutoff||(categories[e.category].point?e.start:e.ongoing?asOf:e.end||e.start)>=cutoff)).sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
  const pages=Math.max(1,Math.ceil(visible.length/24));
  const activePage=Math.min(page??pages-1,pages-1);
  const entries=visible.slice(activePage*24,activePage*24+24);
  const layout=careerFlow(entries,asOf);
  useEffect(()=>{const el=scroll.current;if(el)el.scrollLeft=el.scrollWidth-el.clientWidth;},[career.entries,filter,period,activePage,expanded]);
  useEffect(()=>{if(!expanded)return;const prev=document.body.style.overflow;document.body.style.overflow='hidden';const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setExpanded(false);};window.addEventListener('keydown',close);return()=>{document.body.style.overflow=prev;window.removeEventListener('keydown',close);};},[expanded]);
  return <div className={expanded?'career-flow expanded':'career-flow'}>
    <div className="flow-tools">
      <label><span className="sr-only">흐름 기간</span><select aria-label="흐름 기간" value={period} onChange={e=>{setPeriod(e.target.value);setPage(null);}}><option value="all">전체 기간</option><option value="1">최근 1년 활동</option><option value="3">최근 3년 활동</option></select></label>
      <label><span className="sr-only">흐름 분류</span><select aria-label="흐름 분류" value={filter} onChange={e=>{setFilter(e.target.value);setPage(null);}}><option value="all">모든 분야</option>{Object.entries(categories).map(([key,c])=><option key={key} value={key}>{c.label}</option>)}</select></label>
      <button className="button" onClick={()=>{const el=scroll.current;if(el)el.scrollLeft=0;}}>처음</button>
      <button className="button" onClick={()=>{const el=scroll.current;if(el)el.scrollLeft=el.scrollWidth-el.clientWidth;}}>최근</button>
      <button className="button" aria-label={expanded?'확대 닫기':'그래프 확대'} onClick={()=>setExpanded(!expanded)}>{expanded?<X size={18}/>:<Maximize2 size={18}/>}</button>
    </div>
    {!entries.length?<p className="empty">표시할 기록이 없습니다.</p>:<div className="flow-scroll" ref={scroll} tabIndex={0} role="region" aria-label="커리어 흐름 그래프">
      <svg className="career-flow-chart" width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} aria-label="연도별 경력 기간과 취득일">
        <line x1="20" x2={layout.width-20} y1={layout.baseline} y2={layout.baseline} stroke="#64748b" strokeWidth="2"/>
        {Array.from({length:layout.endYear-layout.startYear+1},(_,i)=>layout.startYear+i).map(year=><g key={year}><line x1={layout.pos(`${year}-01-01`)} x2={layout.pos(`${year}-01-01`)} y1={layout.baseline} y2={layout.baseline+9} stroke="#64748b"/><text x={layout.pos(`${year}-01-01`)} y={layout.baseline+30} textAnchor="middle" fontSize="14" fill="#45566c">{year}</text></g>)}
        {layout.items.map(item=>{const e=item.entry;const color=flowColors[e.category];return categories[e.category].point?<circle key={e.id} cx={item.x} cy={layout.baseline-5} r="5" fill={color}/>:<rect key={e.id} x={item.x} y={layout.baseline-24} width={Math.max(3,item.end-item.x)} height="24" fill={color} fillOpacity=".3" stroke={color} strokeOpacity=".55"/>;})}
        {layout.items.map(item=>{const e=item.entry;const color=flowColors[e.category];const y=layout.baseline-65-item.tier*40;const Icon=flowIcons[e.category];return <g key={e.id} className="flow-event" role="button" tabIndex={0} aria-label={`${categories[e.category].label}: ${e.title}, ${e.start}`} onClick={()=>onSelect?.(e)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect?.(e);}}}><title>{e.title} · {e.start}{!categories[e.category].point?` ~ ${e.ongoing?'현재':e.end}`:''}</title><path d={`M ${Math.min(item.x,item.labelX+item.labelWidth)} ${y+28} H ${item.x} V ${layout.baseline-24}`} fill="none" stroke={color} strokeOpacity=".45" pointerEvents="none"/><rect x={item.labelX-4} y={y} width={item.labelWidth+8} height="34" rx="4" fill="white"/><Icon x={item.labelX} y={y+6} width={20} height={20} color={color}/><text x={item.labelX+27} y={y+23} fontSize="15" fontWeight="600" fill="#233348">{item.label}</text></g>;})}
      </svg>
    </div>}
    {pages>1&&<div className="flow-pages"><button className="button" disabled={!activePage} onClick={()=>setPage(activePage-1)}>이전 기록</button><span>{activePage+1} / {pages}</span><button className="button" disabled={activePage===pages-1} onClick={()=>setPage(activePage+1)}>다음 기록</button></div>}
  </div>;
}
export function Radar({
  career,
  criteria,
  mode = "target",
  compact = false,
}: {
  career: Career;
  criteria: Criteria;
  mode?: "target" | "accepted";
  compact?: boolean;
}) {
  const metrics = criteria.metrics;
  const data = metrics.map((m) => ({
    m,
    value: actual(career, m),
    result: achievement(actual(career, m), m[mode]),
  }));
  const n = data.length;
  const max = 100;
  const visiblePercent = (percent: number) =>
    Math.min(100, Math.max(0, percent));
  const cx = 230,
    cy = 185,
    r = 124;
  const xy = (index: number, percent: number) => {
    const a = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    return [
      cx + (Math.cos(a) * r * percent) / max,
      cy + (Math.sin(a) * r * percent) / max,
    ];
  };
  const polygon = (percent: number) =>
    data.map((_, i) => xy(i, percent).join(",")).join(" ");
  const complete = data.every((d) => d.result.percent !== null);
  return (
    <div className={compact ? "radar-layout compact" : "radar-layout"}>
      <div className="radar-wrap">
        <svg
          viewBox="0 0 460 375"
          role="img"
          aria-label={`역량 달성률 레이더 차트. 최대 눈금 ${max}%. 정확한 값은 비교 표 참조.`}
        >
          {[0.25, 0.5, 0.75, 1].map((k) => (
            <g key={k}>
              <polygon points={polygon(max * k)} fill="none" stroke="#e4eaf1" />
              <text x={cx + 6} y={cy - r * k + 13} fontSize="11" fill="#718199">
                {Math.round(max * k)}%
              </text>
            </g>
          ))}
          {data.map(({ m }, i) => {
            const [x, y] = xy(i, max);
            const [tx, ty] = xy(i, max * 1.19);
            return (
              <g key={m.id}>
                <line x1={cx} x2={x} y1={cy} y2={y} stroke="#e4eaf1" />
                <text
                  x={tx}
                  y={ty + 4}
                  textAnchor="middle"
                  fontSize="13"
                  fill="#425870"
                >
                  {m.name}
                </text>
              </g>
            );
          })}
          {data.every((d) => d.m[mode] !== null && d.m[mode] !== 0) && (
            <polygon
              points={polygon(100)}
              fill="#abc4ec22"
              stroke="#97afd2"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
          )}
          {complete && (
            <polygon
              points={data
                .map((d, i) =>
                  xy(i, visiblePercent(d.result.percent!)).join(","),
                )
                .join(" ")}
              fill="#3e7ad62b"
              stroke="#3976ce"
              strokeWidth="2.5"
            />
          )}
          {data.map(
            (d, i) =>
              d.result.percent !== null && (
                <circle
                  key={d.m.id}
                  cx={xy(i, visiblePercent(d.result.percent))[0]}
                  cy={xy(i, visiblePercent(d.result.percent))[1]}
                  r="4"
                  fill="#3976ce"
                  stroke="white"
                  strokeWidth="2"
                />
              ),
          )}
        </svg>
        <div className="radar-key">
          <span>
            <i />
            나의 달성률
          </span>
          <span>
            <i />
            비교 기준 100%
          </span>
        </div>
      </div>
      <div className="metric-table">
        <table>
          <thead>
            <tr>
              <th>평가 항목</th>
              <th>내 수치</th>
              <th>기준</th>
              <th>달성률</th>
            </tr>
          </thead>
          <tbody>
            {data.map(({ m, value, result }) => (
              <tr key={m.id}>
                <th>
                  {m.name}
                  <small>{m.unit}</small>
                </th>
                <td>{value === null ? "학생 미입력" : format(value)}</td>
                <td>{m[mode] === null ? "기준 미등록" : format(m[mode])}</td>
                <td>
                  {result.percent === null ? (
                    <span className="muted small">{result.status}</span>
                  ) : (
                    <span
                      className={
                        result.percent >= 100 ? "rate achieved" : "rate"
                      }
                    >
                      {format(result.percent)}%
                      {result.percent > 100
                        ? " · 초과 달성"
                        : result.percent === 100
                          ? " · 달성"
                          : " · 미달성"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
