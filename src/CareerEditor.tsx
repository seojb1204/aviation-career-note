import { useEffect, useRef, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Modal } from "./Forms";
import { categories, type Career, type Category } from "./domain";
import {
  hasBulkContent,
  parseClipboard,
  pasteColumns,
  type BulkRow,
} from "./bulk";
import {
  entryToRow,
  newCareerRow,
  profileFields,
  reviewCareer,
} from "./editorModel";

export default function CareerEditor({
  career,
  shared = false,
  onSave,
  onClose,
}: {
  career: Career;
  shared?: boolean;
  onSave: (career: Career) => Promise<void>;
  onClose: () => void;
}) {
  const [base] = useState(() => structuredClone(career));
  const [profile, setProfile] = useState({ ...career.profile });
  const [rows, setRows] = useState(() => career.entries.map(entryToRow));
  const [confirmed, setConfirmed] = useState([...career.confirmed]);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState(false);
  const [closing, setClosing] = useState(false);
  const lock = useRef(false);
  const status = useRef<HTMLParagraphElement>(null);
  const dirty =
    JSON.stringify(profile) !== JSON.stringify(base.profile) ||
    JSON.stringify(rows) !== JSON.stringify(base.entries.map(entryToRow)) ||
    JSON.stringify(confirmed) !== JSON.stringify(base.confirmed) ||
    !!paste;
  const review = reviewCareer(base, profile, rows, confirmed);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = () => {
    if (lock.current) return;
    if (dirty) setClosing(true);
    else onClose();
  };
  const jump = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const section = document.getElementById(event.currentTarget.hash.slice(1));
    const modal = section?.closest<HTMLElement>(".modal");
    if (!section || !modal) return;
    const header =
      modal.querySelector("header")?.getBoundingClientRect().height || 0;
    modal.scrollTo({
      top:
        modal.scrollTop +
        section.getBoundingClientRect().top -
        modal.getBoundingClientRect().top -
        header -
        16,
      behavior: "instant",
    });
    const heading = section.querySelector("h3");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  };
  const update = (id: string, patch: Partial<BulkRow>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setError("");
  };
  const append = (added: BulkRow[]) => {
    const unknown = added.findIndex(
      (r) => !Object.hasOwn(categories, r.category),
    );
    if (unknown >= 0)
      throw Error(
        `${unknown + 1}행의 종류를 확인해 주세요. 종류에는 ${Object.values(
          categories,
        )
          .map((c) => c.label)
          .join("·")} 중 하나를 입력하세요. 표 내용은 유지됩니다.`,
      );
    if (rows.length + added.length > 1000)
      throw Error("전체 기록은 1,000건까지 입력할 수 있습니다.");
    setRows((rs) => [...rs, ...added]);
    setError("");
  };
  const keepDraft = () => {
    const quote = (s: string) =>
      /[\t\n\r"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    const data = [
      pasteColumns,
      ...rows
        .filter(hasBulkContent)
        .map((r) => [
          categories[r.category as Category]?.label || r.category,
          r.title,
          r.organization,
          r.start,
          r.ongoing ? "진행 중" : r.end,
          r.value,
          r.subtype,
          r.scale,
          r.description,
        ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + data.map((r) => r.map(quote).join("\t")).join("\n")],
        { type: "text/tab-separated-values;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "커리어노트-입력중.tsv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const save = async () => {
    if (lock.current) return;
    setChecked(true);
    const message = paste.trim()
      ? "붙여넣은 표를 먼저 입력 목록에 추가하거나 비워 주세요."
      : review.error ||
        (!review.valid ? "표시된 기록 오류를 수정해 주세요." : "");
    if (message) {
      setError(message);
      setTimeout(() => status.current?.focus(), 0);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (JSON.stringify(career) !== JSON.stringify(base))
        throw Error(
          "다른 화면에서 기록이 변경되었습니다. 입력 기록을 보관하고 화면을 다시 열어 주세요.",
        );
      await onSave(review.career);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="career-editor-shell">
      <Modal title="전체 입력·수정" onClose={close}>
        <div className="career-editor" aria-busy={busy}>
          {closing && (
            <section className="editor-close" role="alert">
              <strong>저장하지 않은 입력을 닫을까요?</strong>
              <p>저장된 기존 기록은 유지됩니다. 현재 수정 내용은 사라집니다.</p>
              <button className="button" onClick={() => setClosing(false)}>
                계속 입력
              </button>
              <button className="button danger" onClick={onClose}>
                수정 취소하고 닫기
              </button>
            </section>
          )}
          <p
            ref={status}
            tabIndex={-1}
            className={error ? "error" : "muted"}
            role={error ? "alert" : "status"}
          >
            {error}
          </p>
          <fieldset disabled={busy || closing} className="bulk-fieldset">
            <nav className="editor-jumps" aria-label="입력 항목 바로가기">
              <a href="#editor-profile" onClick={jump}>
                기본 정보
              </a>
              {Object.entries(categories).map(([key, c]) => (
                <a key={key} href={`#editor-${key}`} onClick={jump}>
                  {c.label}
                </a>
              ))}
            </nav>
            <section id="editor-profile" className="editor-section">
              <h3>기본 정보</h3>
              <div className="form-grid">
                {profileFields.map(([key, label]) => (
                  <label key={key}>
                    {label}
                    {key === "name" || key === "studentId" ? " *" : ""}
                    <input
                      aria-label={label}
                      maxLength={100}
                      type={key === "email" ? "email" : "text"}
                      value={profile[key]}
                      onChange={(e) =>
                        setProfile({ ...profile, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            </section>
            <section className="editor-import">
              <details>
                <summary>Excel·Google Sheets 표 붙여넣기</summary>

                <label>
                  표 내용 (탭으로 구분된 여러 행)
                  <textarea
                    rows={4}
                    placeholder={pasteColumns.join(" / ")}
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                  />
                </label>
                <button
                  className="button"
                  onClick={() => {
                    try {
                      append(parseClipboard(paste));
                      setPaste("");
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  표를 입력 목록에 추가
                </button>
              </details>
              <button className="button" onClick={keepDraft}>
                입력 기록 보관 (TSV)
              </button>
            </section>
            {Object.entries(categories).map(([key, category]) => {
              const items = rows.filter((r) => r.category === key);
              const numeric = [
                "education",
                "language",
                "volunteer",
                "training",
              ].includes(key);
              return (
                <section
                  id={`editor-${key}`}
                  key={key}
                  className="editor-section"
                >
                  <div className="editor-section-title">
                    <h3>{category.label}</h3>
                    <button
                      className="button"
                      onClick={() => {
                        try {
                          append([newCareerRow(key as Category)]);
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      <Plus size={16} />
                      {category.label} 추가
                    </button>
                  </div>
                  {!items.length ? null : (
                    <div
                      className="editor-table-scroll"
                      role="region"
                      aria-label={`${category.label} 입력표`}
                      tabIndex={0}
                    >
                      <table className="editor-table">
                        <thead>
                          <tr>
                            <th>활동 / 학교·기관</th>
                            <th>
                              {category.point ? "취득·응시·수상일" : "기간"}
                            </th>
                            <th>
                              {key === "education"
                                ? "학력·학점"
                                : numeric
                                  ? "종류·수치"
                                  : "세부 종류"}
                            </th>
                            <th>상세 내용 / 분류</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((r, index) => {
                            const label = `${category.label} ${index + 1}`;
                            const existing = base.entries.some(
                              (e) => e.id === r.id,
                            );
                            const input = (
                              field:
                                | "title"
                                | "organization"
                                | "start"
                                | "end"
                                | "value"
                                | "subtype",
                              name: string,
                              type = "text",
                            ) => (
                              <label>
                                {name}
                                <input
                                  aria-label={`${label} ${name}`}
                                  type={type}
                                  maxLength={100}
                                  value={r[field]}
                                  disabled={field === "end" && r.ongoing}
                                  step={type === "number" ? "any" : undefined}
                                  min={type === "number" ? 0 : undefined}
                                  onChange={(e) =>
                                    update(r.id, { [field]: e.target.value })
                                  }
                                />
                              </label>
                            );
                            return (
                              <tr
                                key={r.id}
                                className={
                                  checked && review.errors[r.id]
                                    ? "editor-invalid"
                                    : ""
                                }
                              >
                                <td>
                                  {input(
                                    "title",
                                    key === "education" ? "학교명" : "활동명",
                                  )}
                                  {input("organization", "기관 / 소속")}
                                  {checked && review.errors[r.id] && (
                                    <p className="error" role="alert">
                                      {review.errors[r.id]}
                                    </p>
                                  )}
                                </td>
                                <td>
                                  {input(
                                    "start",
                                    category.point ? "날짜" : "시작일",
                                    "date",
                                  )}
                                  {!category.point && (
                                    <>
                                      {input("end", "종료일", "date")}
                                      <label className="check">
                                        <input
                                          aria-label={`${label} 진행 중`}
                                          type="checkbox"
                                          checked={r.ongoing}
                                          onChange={(e) =>
                                            update(r.id, {
                                              ongoing: e.target.checked,
                                            })
                                          }
                                        />
                                        진행 중 / 재학 중
                                      </label>
                                    </>
                                  )}
                                </td>
                                <td>
                                  {input(
                                    "subtype",
                                    key === "education"
                                      ? "학력 구분"
                                      : key === "language"
                                        ? "시험 종류"
                                        : "세부 종류",
                                  )}
                                  {numeric &&
                                    input(
                                      "value",
                                      key === "education"
                                        ? "학점"
                                        : key === "language"
                                          ? "점수"
                                          : "시간",
                                      "number",
                                    )}
                                  {key === "education" && (
                                    <label>
                                      학점 만점
                                      <select
                                        aria-label={`${label} 학점 만점`}
                                        value={r.scale || "4.5"}
                                        onChange={(e) =>
                                          update(r.id, {
                                            scale: e.target.value,
                                          })
                                        }
                                      >
                                        <option value="4.5">4.5</option>
                                        <option value="4.3">4.3</option>
                                        <option value="4">4.0</option>
                                      </select>
                                    </label>
                                  )}
                                </td>
                                <td>
                                  <label>
                                    상세 내용
                                    <textarea
                                      aria-label={`${label} 상세 내용`}
                                      rows={3}
                                      maxLength={2000}
                                      value={r.description}
                                      onChange={(e) =>
                                        update(r.id, {
                                          description: e.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label>
                                    분류
                                    <select
                                      aria-label={`${label} 분류`}
                                      value={r.category}
                                      onChange={(e) =>
                                        update(r.id, {
                                          category: e.target.value,
                                        })
                                      }
                                    >
                                      {Object.entries(categories).map(
                                        ([k, c]) => (
                                          <option key={k} value={k}>
                                            {c.label}
                                          </option>
                                        ),
                                      )}
                                    </select>
                                  </label>
                                  {!existing && (
                                    <button
                                      className="button"
                                      aria-label={`${label} 새 행 제거`}
                                      onClick={() =>
                                        setRows((rs) =>
                                          rs.filter((x) => x.id !== r.id),
                                        )
                                      }
                                    >
                                      새 행 제거
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={confirmed.includes(key as Category)}
                      onChange={(e) =>
                        setConfirmed(
                          e.target.checked
                            ? [...confirmed, key as Category]
                            : confirmed.filter((c) => c !== key),
                        )
                      }
                    />
                    {category.label} 경험 없음
                  </label>
                </section>
              );
            })}
          </fieldset>
          <footer className="editor-save">
            <button className="button" disabled={busy} onClick={close}>
              닫기
            </button>
            <button
              className="button primary"
              disabled={busy || closing}
              onClick={save}
            >
              <Save size={18} />
              {busy ? "저장 중…" : "전체 저장"}
            </button>
          </footer>
        </div>
      </Modal>
    </div>
  );
}
