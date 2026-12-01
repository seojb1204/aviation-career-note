import { actual, achievement, categories, format, type Career, type Criteria, type Entry } from "./domain";
import { entryValue } from "./domain";
import { Radar } from "./Charts";

const highSchool = (entry: Entry) => entry.category === "education" && entry.subtype === "고등학교";
const day = (value: string) => Date.parse(`${value}T00:00:00Z`);
const visibleEnd = (entry: Entry, asOf: string) => entry.ongoing ? asOf : (entry.end || entry.start);
const label = (entry: Entry, asOf: string) => `${entry.start}${categories[entry.category].point ? "" : `–${entry.ongoing ? "현재" : visibleEnd(entry, asOf)}`}`;

function ResumeTimeline({ career }: { career: Career }) {
  const asOf = career.asOf || new Date().toISOString().slice(0, 10);
  const ordered = [...career.entries].filter(entry => Number.isFinite(day(entry.start))).sort((a, b) => a.start.localeCompare(b.start));
  const older = ordered.filter(highSchool);
  const main = ordered.filter(entry => !highSchool(entry));
  const times = main.flatMap(entry => [day(entry.start), day(visibleEnd(entry, asOf))]).filter(Number.isFinite);
  const min = times.length ? Math.min(...times) : day(asOf);
  const max = times.length ? Math.max(...times) : min + 86400000;
  const span = Math.max(86400000, max - min);
  const position = (value: string) => 22 + Math.max(0, Math.min(1, (day(value) - min) / span)) * 76;
  const shown = [...older.slice(-1), ...main.slice(-9)];
  return <div className="resume-timeline">
    <div className="resume-axis"><span>이전 학력</span><span className="resume-axis-break">// 축 압축</span><span>{new Date(min).getUTCFullYear()}</span><span>{new Date(max).getUTCFullYear()}</span></div>
    <div className="resume-track">
      {shown.map(entry => {
        const old = highSchool(entry);
        const left = old ? 1 : position(entry.start);
        const right = old ? 18 : position(visibleEnd(entry, asOf));
        const color = entry.category === "education" ? "#5f9bd0" : entry.category === "career" ? "#62b457" : entry.category === "activity" ? "#8c65b8" : "#d69531";
        return <div className="resume-track-row" key={entry.id}>
          <span className="resume-track-label">{entry.title}</span>
          <span className="resume-bar" style={{ left: `${left}%`, width: `${Math.max(1.2, right - left)}%`, background: color }} />
          <span className="resume-track-date">{label(entry, asOf)}</span>
        </div>;
      })}
      {!shown.length && <p>기록 없음</p>}
    </div>
    <p className="resume-axis-note">고등학교 구간은 축을 압축해 표시했습니다. 날짜와 실제 활동 기간은 기록 그대로입니다.</p>
  </div>;
}

export default function ResumePrint({ career, criteria }: { career: Career; criteria: Criteria }) {
  const asOf = career.asOf || new Date().toISOString().slice(0, 10);
  const groups = Object.entries(categories).filter(([key]) => career.entries.some(entry => entry.category === key));
  const school = career.entries.filter(highSchool);
  const primary = groups.filter(([key]) => key !== "education").concat(groups.filter(([key]) => key === "education"));
  return <div className="resume-print">
    <article className="resume-page">
      <header className="resume-header"><span>커리어노트 · 커리어 요약</span><span>{asOf}</span></header>
      <div className="resume-profile"><div className="resume-avatar" aria-hidden="true">{career.profile.name?.slice(0, 1) || "C"}</div><div><h1>{career.profile.name || "이름 미입력"}</h1><p>{career.profile.studentId || "학번 미입력"} · {career.profile.department} · {career.profile.grade}학년</p><p>{career.profile.email} {career.profile.phone}</p></div></div>
      <h2>커리어 흐름</h2><ResumeTimeline career={career} />
      <div className="resume-cards">{primary.filter(([key]) => key !== "education").concat(primary.filter(([key]) => key === "education")).map(([key, group]) => {
        const entries = career.entries.filter(entry => entry.category === key && !highSchool(entry));
        if (!entries.length) return null;
        return <section className="resume-card" key={key}><h3>{group.label} <small>{entries.length}건</small></h3>{entries.slice(0, 2).map(entry => <p key={entry.id}><b>{entry.title}</b> · {entry.organization}<br/><span>{label(entry, asOf)}{entryValue(entry) !== null ? ` · ${format(entryValue(entry))}${entry.scale ? `/${entry.scale}` : ""}` : ""}</span></p>)}{entries.length > 2 && <small>외 {entries.length - 2}건</small>}</section>;
      })}</div>
      {!!school.length && <p className="resume-older">이전 학력 · {school.map(entry => `${entry.title} (${label(entry, asOf)})`).join(" · ")}</p>}
      <footer>커리어노트 <span>1 / 2</span></footer>
    </article>
    <article className="resume-page resume-comparison">
      <header className="resume-header"><span>커리어노트 · 취업 역량 비교</span><span>{asOf}</span></header>
      <h1>취업 역량 비교</h1><p>{career.profile.name || "이름 미입력"} · {career.profile.studentId || "학번 미입력"}</p>
      <Radar career={career} criteria={criteria} />
      <div className="resume-goal-list">{criteria.metrics.map(metric => { const value = actual(career, metric); const result = achievement(value, metric.target); return <div key={metric.id}><b>{metric.name}</b><span>내 수치 {format(value)} {metric.unit}</span><span>목표치 {metric.target === null ? "미등록" : `${format(metric.target)} ${metric.unit}`}</span><strong>{result.percent === null ? result.status : `${format(result.percent)}%`}</strong></div>; })}</div>
      <p className="resume-disclaimer">달성률은 목표 대비 비율이며 합격 확률이 아닙니다.</p>
      <footer>커리어노트 <span>2 / 2</span></footer>
    </article>
  </div>;
}
