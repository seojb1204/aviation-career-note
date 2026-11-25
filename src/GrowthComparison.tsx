import { useState } from "react";
import { actual, format, type Submission } from "./domain";
export default function GrowthComparison({
  submissions,
}: {
  submissions: Submission[];
}) {
  const [student, setStudent] = useState("");
  const [previous, setPrevious] = useState("");
  const students = submissions.filter(
    (s, i, all) =>
      all.findIndex(
        (x) => (x.ownerId || x.studentId) === (s.ownerId || s.studentId),
      ) === i,
  );
  const history = submissions.filter(
    (s) => (s.ownerId || s.studentId) === student,
  );
  const latest = history[0];
  const old = history.find((s) => s.id === previous);
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>학생별 성장 기록 비교</h2>
          <p>선택한 학생의 최신 제출본과 이전 제출본을 비교합니다.</p>
        </div>
      </div>
      <div className="form-grid">
        <label>
          제출 학생
          <select
            value={student}
            onChange={(e) => {
              setStudent(e.target.value);
              setPrevious("");
            }}
          >
            <option value="">학생 선택</option>
            {students.map((s) => (
              <option
                key={s.ownerId || s.studentId}
                value={s.ownerId || s.studentId}
              >
                {s.career.profile.name} · {s.studentId}
              </option>
            ))}
          </select>
        </label>
        <label>
          이전 학기 / 제출본
          <select
            value={previous}
            onChange={(e) => setPrevious(e.target.value)}
            disabled={history.length < 2}
          >
            <option value="">이전 제출본 선택</option>
            {history.slice(1).map((s) => (
              <option value={s.id} key={s.id}>
                {s.semester} · {new Date(s.submittedAt).toLocaleString("ko-KR")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {student && history.length < 2 && (
        <p className="small muted">
          성장 비교에는 제출본이 2개 이상 필요합니다.
        </p>
      )}
      {latest && old && (
        <>
          <div className="table-scroll">
            <table className="growth">
              <thead>
                <tr>
                  <th>항목</th>
                  <th>{old.semester} 제출본</th>
                  <th>{latest.semester} 최신 제출본</th>
                  <th>기준·집계 변경</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...new Set([
                    ...old.criteria.metrics.map((m) => m.id),
                    ...latest.criteria.metrics.map((m) => m.id),
                  ]),
                ].map((id) => {
                  const a = old.criteria.metrics.find((m) => m.id === id),
                    b = latest.criteria.metrics.find((m) => m.id === id);
                  return (
                    <tr key={id}>
                      <th>{b?.name || a!.name}</th>
                      <td>
                        {a
                          ? `${format(actual(old.career, a))} ${a.unit}`
                          : "당시 항목 없음"}
                      </td>
                      <td>
                        {b
                          ? `${format(actual(latest.career, b))} ${b.unit}`
                          : "현재 항목 없음"}
                      </td>
                      <td>
                        {!a || !b
                          ? "항목 추가 / 삭제"
                          : JSON.stringify(a) === JSON.stringify(b)
                            ? "동일"
                            : "변경됨 · 단순 증감 비교 주의"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            각 제출 당시의 집계 기준을 사용합니다. 과거 제출본의 이력과 평가
            기준은 변경되지 않습니다.
          </p>
        </>
      )}
    </section>
  );
}
