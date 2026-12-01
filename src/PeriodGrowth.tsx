import { useState } from 'react';
import { actual, format, today, type Career, type Criteria } from './domain';
import { careerAt } from './reporting';

export default function PeriodGrowth({ career, criteria }: { career: Career; criteria: Criteria }) {
  const now = today();
  const [date, setDate] = useState(`${now.slice(0, 4)}-01-01`);
  const [period, setPeriod] = useState('custom');
  const end = career.asOf || now;
  const prior = careerAt(career, date);
  return <section className="panel">
    <h3>기간별 성장 비교</h3>
    <div className="form-grid">
      <label>비교 기간<select value={period} onChange={e => {
        const p = e.target.value; setPeriod(p);
        const year = Number(end.slice(0,4)); const month = Number(end.slice(5,7));
        setDate(p === 'month' ? `${end.slice(0,7)}-01` : p === 'semester' ? `${month<3?year-1:year}-${month>=9 || month<3 ? '09' : '03'}-01` : career.entries.map(e => e.start).sort()[0] || end);
      }}><option value="custom">직접 선택</option><option value="month">이번 달</option><option value="semester">이번 학기 (3·9월 시작)</option><option value="all">전체 기간</option></select></label>
      <label>비교 기준일<input type="date" value={date} max={end} onChange={e => { setDate(e.target.value); setPeriod('custom'); }} /></label>
    </div>
    {date && date <= end && <div className="table-scroll"><table><thead><tr><th>역량</th><th>{date}</th><th>{end}</th><th>변화</th></tr></thead><tbody>{criteria.metrics.map(m => {
      const before = actual(prior,m,date); const after = actual(careerAt(career,end),m,end);
      return <tr key={m.id}><th>{m.name}</th><td>{format(before)}</td><td>{format(after)}</td><td>{before !== null && after !== null ? format(after-before) : '비교 자료 없음'}</td></tr>;
    })}</tbody></table></div>}
    <p className="small muted">현재 남아 있는 기록의 활동 날짜로 비교합니다. 수정·삭제 전 화면을 복원한 값은 아닙니다. 비교 양쪽에 평가 기준 {criteria.version || '미등록'}의 동일한 집계 방식을 적용합니다.</p>
  </section>;
}
