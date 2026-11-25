import { useState } from "react";
import {
  actual,
  achievement,
  categories,
  format,
  timelineLayout,
  today,
  type Career,
  type Criteria,
  type Entry,
} from "./domain";
export function Timeline({
  career,
  onSelect,
}: {
  career: Career;
  onSelect?: (e: Entry) => void;
}) {
  const asOf = career.asOf || today();
  const layout = timelineLayout(career.entries, asOf);
  const [filter, setFilter] = useState("all");
  let y = 30;
  const bands = layout.rows
    .filter((r) => filter === "all" || r.cat === filter)
    .map((r) => {
      const start = y;
      const rows = r.entries.map((e) => {
        const top = y;
        y += Math.max(36, r.height + 19);
        return { ...e, y: top };
      });
      y = Math.max(y, start + 40) + 15;
      return { ...r, y: start, end: y, entries: rows };
    });
  const width = 1050,
    left = 165,
    plot = 845,
    axis = y + 15;
  return (
    <>
      <div className="chart-toolbar">
        <div className="legend">
          {layout.rows.map((r) => (
            <button
              key={r.cat}
              className={
                filter === r.cat ? "legend-item selected" : "legend-item"
              }
              onClick={() => setFilter(filter === r.cat ? "all" : r.cat)}
            >
              <span style={{ background: categories[r.cat].color }} />
              {categories[r.cat].label}
            </button>
          ))}
        </div>
        <span className="muted small">
          활동을 선택하면 상세 정보를 볼 수 있어요
        </span>
      </div>
      <div className="timeline-scroll">
        <svg
          className="timeline"
          viewBox={`0 0 ${width} ${axis + 45}`}
          role="img"
          aria-label="연도별 커리어 타임라인. 각 활동은 아래 상세 목록에서도 확인할 수 있습니다."
        >
          {Array.from(
            { length: layout.endYear - layout.startYear + 1 },
            (_, i) => layout.startYear + i,
          ).map((year) => {
            const x = left + (layout.pos(`${year}-01-01`) / 100) * plot;
            return (
              <g key={year}>
                <line x1={x} x2={x} y1="12" y2={axis} stroke="#e8edf3" />
                <text
                  x={x}
                  y={axis + 26}
                  textAnchor="middle"
                  fill="#65758a"
                  fontSize="14"
                >
                  {year}
                </text>
              </g>
            );
          })}
          {bands.map((r) => (
            <g key={r.cat}>
              <text x="4" y={r.y + 16} fontSize="14" fill="#40536b">
                {categories[r.cat].label}
              </text>
              <line
                x1="0"
                x2={width}
                y1={r.end - 8}
                y2={r.end - 8}
                stroke="#f0f3f7"
              />
              {!r.entries.length && (
                <text x={left} y={r.y + 16} fill="#8793a4" fontSize="13">
                  등록된 이력 없음
                </text>
              )}
              {r.entries.map((e) => {
                const x = left + (layout.pos(e.start) / 100) * plot;
                const w =
                  ((layout.pos(e.ongoing ? asOf : e.end || e.start) -
                    layout.pos(e.start)) /
                    100) *
                  plot;
                const point = categories[e.category].point;
                const labelLeft = x > 850;
                return (
                  <g
                    key={e.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`${categories[e.category].label}: ${e.title}, ${e.start}${point ? "" : `부터 ${e.ongoing ? career.asOf || "현재" : e.end}까지`}`}
                    onClick={() => onSelect?.(e)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect?.(e);
                      }
                    }}
                    className="chart-activity"
                  >
                    <title>
                      {e.title} · {e.start}{" "}
                      {point
                        ? ""
                        : `~ ${e.ongoing ? career.asOf || "현재" : e.end}`}
                    </title>
                    {point ? (
                      <circle
                        cx={x}
                        cy={e.y + 12}
                        r="5"
                        fill={categories[e.category].color}
                      />
                    ) : (
                      <rect
                        x={x}
                        y={e.y + 18}
                        width={Math.max(0, w)}
                        height={r.height}
                        rx="3"
                        fill={categories[e.category].color}
                      />
                    )}
                    <text
                      x={point ? x + (labelLeft ? -12 : 12) : x}
                      y={e.y + (point ? 16 : 10)}
                      textAnchor={labelLeft ? "end" : "start"}
                      fontSize="13"
                      fill="#344b65"
                    >
                      {e.title}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
          <line
            x1={left + (layout.pos(asOf) / 100) * plot}
            x2={left + (layout.pos(asOf) / 100) * plot}
            y1="0"
            y2={axis}
            stroke="#487cc8"
            strokeDasharray="4 4"
          />
          <text
            x={left + (layout.pos(asOf) / 100) * plot - 5}
            y="11"
            textAnchor="end"
            fill="#346bbe"
            fontSize="12"
          >
            {career.asOf ? "제출 시점" : "현재"}
          </text>
        </svg>
      </div>
    </>
  );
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
  const max = Math.max(
    125,
    Math.ceil(Math.max(100, ...data.map((d) => d.result.percent || 0)) / 25) *
      25,
  );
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
                .map((d, i) => xy(i, d.result.percent!).join(","))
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
                  cx={xy(i, d.result.percent)[0]}
                  cy={xy(i, d.result.percent)[1]}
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
        {!complete && (
          <p className="small muted">
            입력 또는 기준이 없는 항목은 연결하지 않습니다.
          </p>
        )}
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
                <td>{format(value)}</td>
                <td>{m[mode] === null ? "미등록" : format(m[mode])}</td>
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
