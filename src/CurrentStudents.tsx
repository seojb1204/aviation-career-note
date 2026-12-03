import { entryValue } from "./domain";
import { useEffect, useRef, useState } from "react";
import {
  categories,
  format,
  type Criteria,
  type Entry,
} from "./domain";
import type { Backend, CurrentStudent } from "./backend";
import { createStaffExcel, download, excelFilename } from "./exports";
import ChangeHistory from "./ChangeHistory";
import StudentCareerView from "./StudentCareerView";
import CareerEditor from "./CareerEditor";

export default function CurrentStudents({
  backend,
  demo,
  criteria,
  viewerKey = 'demo',
  onDemoSave,
}: {
  backend?: Pick<Backend, "listCurrentStudents" | "listChanges" | "saveStudent" | "auditExport">;
  demo: CurrentStudent[];
  criteria: Criteria;
  viewerKey?: string;
  onDemoSave?: (career: CurrentStudent['career']) => Promise<void>;
}) {
  const [editing,setEditing] = useState<CurrentStudent|null>(null);
  const [rows, setRows] = useState<CurrentStudent[]>(backend ? [] : demo);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(!!backend);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState("");
  const [exporting, setExporting] = useState(false);
  const generation = useRef(0);
  const refresh = async () => {
    const request = ++generation.current;
    setBusy(true);
    setError("");
    // Do not retain old student data after an access failure or membership change.
    setRows([]);
    try {
      const next: CurrentStudent[] = [];
      if (backend) {
        let cursor: string | undefined;
        for (;;) {
          const page = await backend.listCurrentStudents(cursor);
          if (request !== generation.current) return;
          next.push(...page);
          if (page.length < 50) break;
          const last = page.at(-1)!.owner_id;
          if (last === cursor)
            throw Error("학생 목록을 갱신하지 못했습니다. 다시 시도해 주세요.");
          cursor = last;
        }
      } else next.push(...demo);
      if (request !== generation.current) return;
      setRows(next);
      setSelected((id) => (next.some((s) => s.owner_id === id) ? id : null));
      setCheckedAt(new Date().toLocaleString("ko-KR"));
    } catch (e) {
      if (request === generation.current) {setError((e as Error).message);setEditing(null);}
    } finally {
      if (request === generation.current) setBusy(false);
    }
  };
  useEffect(() => {
    void refresh();
    return () => {
      generation.current++;
    };
  }, [backend]);
  useEffect(() => {
    if (!backend) return;
    const resume = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, [backend]);
  const current = rows.find((s) => s.owner_id === selected);
  const filtered = rows
    .filter(s => `${s.career.profile.name} ${s.career.profile.studentId}`
      .toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.owner_id.localeCompare(b.owner_id));
  const name = (s: CurrentStudent) => s.career.profile.name || "이름 미입력";
  const showEntry = (e: Entry) => (
    <article className="live-entry" key={e.id}>
      <div>
        <span className="pill">{categories[e.category].label}</span>
        <strong>{e.title}</strong>
      </div>
      <p>
        {e.start}
        {!categories[e.category].point &&
          ` ~ ${e.ongoing ? "현재" : e.end}`} ·{" "}
        {e.organization || "기관 미입력"}
      </p>
      <p>
        {e.subtype}{" "}
        {entryValue(e) !== null && (
          <strong>
            {format(entryValue(e))}
            {e.category === "education" ? ` / ${e.scale || 4.5}` : ""}
          </strong>
        )}
      </p>
      {e.description && <p className="live-description">{e.description}</p>}
    </article>
  );
  return (
    <section className="panel" aria-busy={busy}>
      <div className="panel-head">
        <div>
          <h2>{current ? `${name(current)}의 최신 기록` : "학생 최신 기록"}</h2>
        </div>
      </div>
      <div className="record-tools">
        {selected && (
          <button className="button" onClick={() => setSelected(null)}>
            학생 목록
          </button>
        )}
        <button
          className="button"
          disabled={busy}
          onClick={() => void refresh()}
        >
          {busy ? "불러오는 중" : "최신 기록 새로고침"}
        </button>
        <button
          className="button"
          disabled={busy || !!error || !rows.length || exporting}
          onClick={async () => {
            setExporting(true);
            try {
              if (backend?.auditExport) await backend.auditExport((current ? [current] : filtered).map(s=>s.owner_id), 'excel');
              download(
                await createStaffExcel(
                  (current ? [current] : filtered).map((s) => ({
                    career: s.career,
                    criteria,
                    currentOwnerId: s.owner_id,
                    updatedAt: s.updated_at,
                  })),
                ),
                excelFilename("커리어노트_최신기록"),
              );
            } catch {
              setError(
                "파일 생성에 실패했습니다. 최신 기록을 새로고침하고 다시 시도해 주세요.",
              );
            } finally {
              setExporting(false);
            }
          }}
        >
          최신 기록 Excel
        </button>
      </div>
      <p className="small muted">{checkedAt && `조회 시각 ${checkedAt}`}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!busy &&
        !error &&
        (current ? (
          <>
            <p>
              {current.career.profile.studentId || "학번 미입력"} ·{" "}
              {current.career.profile.grade || "학년 미입력"} · 마지막 저장{" "}
              {current.updated_at
                ? new Date(current.updated_at).toLocaleString("ko-KR")
                : "체험 기록"}
            </p>
            {(backend?.saveStudent || onDemoSave) && <button className="button primary" onClick={()=>setEditing(structuredClone(current))}>기본정보·기록 편집</button>}
            <StudentCareerView key={current.owner_id} career={current.career} criteria={criteria}/>
<details><summary>변경 이력</summary>            <ChangeHistory
              key={current.owner_id + checkedAt}
              backend={backend}
              owner={current.owner_id}
            />
</details>
            <h3>날짜별 기록</h3>

            {[...current.career.entries]
              .sort(
                (a, b) =>
                  b.start.localeCompare(a.start) || a.id.localeCompare(b.id),
              )
              .map(showEntry)}
            {!current.career.entries.length && (
              <p className="empty">
                기본 정보만 저장한 학생입니다. 아직 활동 기록이 없습니다.
              </p>
            )}
          </>
        ) : (
          <>
<label className="search-field">
              학생 검색{" "}
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="이름 또는 학번"
              />
            </label>
            <div className="mobile-student-cards">
              {filtered.map((s) => (
                <button
                  className="student-card"
                  key={s.owner_id}
                  onClick={() => {
                    setSelected(s.owner_id);
                    void refresh();
                  }}
                >
                  <strong>{name(s)}</strong>
                  <span>{s.career.profile.studentId}</span>
                  <span>기록 {s.career.entries.length}건</span>
                  <span>
                    마지막 저장{" "}
                    {s.updated_at
                      ? new Date(s.updated_at).toLocaleString("ko-KR")
                      : "체험 기록"}
                  </span>
                  <b>기록 보기 →</b>
                </button>
              ))}
            </div>
            <div className="table-scroll desktop-students">
              <table className="students">
                <thead>
                  <tr>
                    <th>학생</th>
                    <th>마지막 저장</th>
                    <th>기록 수</th>
                    <th>열람</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => (
                    <tr key={s.owner_id}>
                      <td>
                        <strong>{name(s)}</strong>
                        <small>
                          {s.career.profile.studentId || "학번 미입력"}
                        </small>
                      </td>
                      <td>
                        {s.updated_at
                          ? new Date(s.updated_at).toLocaleString("ko-KR")
                          : "체험 기록"}
                      </td>
                      <td>{s.career.entries.length}건</td>
                      <td>
                        <button
                          className="text-button"
                          onClick={() => {
                            setSelected(s.owner_id);
                            void refresh();
                          }}
                        >
                          {name(s)} 기록 보기
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filtered.length && (
              <p className="empty">
                {search
                  ? "검색 조건에 맞는 학생이 없습니다."
                  : "아직 저장한 학생 기록이 없습니다."}
              </p>
            )}
          </>
        ))}
      {editing && <CareerEditor career={editing.career} draftKey={`staff:${viewerKey}:${editing.owner_id}`} onClose={()=>setEditing(null)} onSave={async career=>{
        const saved = backend?.saveStudent ? await backend.saveStudent(editing,career) : await (async()=>{
          if(!onDemoSave)throw Error('편집 권한이 없습니다.');
          await onDemoSave(career);return {...editing,career,revision:editing.revision+1,updated_at:new Date().toISOString()};
        })();
        setRows(currentRows=>currentRows.map(row=>row.owner_id===saved.owner_id?saved:row));
        setCheckedAt(new Date().toLocaleString('ko-KR'));
      }}/>}
    </section>
  );
}
