import { actual, achievement, format, type Career, type Criteria } from './domain';
export { Timeline } from './CareerTimeline';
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
                  fontSize="16"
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
              data-testid="student-radar-area"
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
          {!complete && data.map((d, i) => {
            const next = data[(i + 1) % n];
            if (d.result.percent === null || next.result.percent === null) return null;
            const [x1, y1] = xy(i, visiblePercent(d.result.percent));
            const [x2, y2] = xy((i + 1) % n, visiblePercent(next.result.percent));
            return <line key={d.m.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#3976ce" strokeWidth="2.5" />;
          })}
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
                <td>{format(value)}</td>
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
