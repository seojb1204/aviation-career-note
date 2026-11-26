import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  ClipboardPaste,
  ArrowLeft,
  Check,
  Download,
} from "lucide-react";
import { Modal } from "./Forms";
import { categories, type Entry } from "./domain";
import {
  blankBulkRow,
  BULK_LIMIT,
  hasBulkContent,
  parseClipboard,
  pasteColumns,
  reviewBulk,
  type BulkRow,
} from "./bulk";

export default function BulkEntry({
  open,
  existing,
  onClose,
  onSave,
}: {
  open: boolean;
  existing: Entry[];
  onClose: () => void;
  onSave: (rows: BulkRow[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<BulkRow[]>(() => [blankBulkRow()]);
  const [paste, setPaste] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const review = reviewBulk(rows, existing);
  const dirty = rows.some(hasBulkContent) || Boolean(paste);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  useEffect(() => {
    if (open && reviewing) heading.current?.focus();
  }, [open, reviewing]);
  if (!open) return null;
  const update = (id: string, patch: Partial<BulkRow>) => {
    setRows((current) =>
      current.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
    setError("");
  };
  const add = () => {
    if (rows.length >= BULK_LIMIT) {
      setError(`입력 행은 최대 ${BULK_LIMIT}개입니다. 빈 행을 지워 주세요.`);
      return;
    }
    setRows((current) => [...current, blankBulkRow()]);
  };
  const importPaste = () => {
    try {
      const imported = parseClipboard(paste);
      const current = rows.filter(hasBulkContent);
      if (current.length + imported.length > BULK_LIMIT)
        throw Error(
          `한 번에 ${BULK_LIMIT}건까지 입력할 수 있습니다. 기존 입력도 포함됩니다.`,
        );
      setRows([...current, ...imported]);
      setPaste("");
      setPasteOpen(false);
      setChecked(true);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const downloadDraft = () => {
    const quote = (s: string) =>
      /[\t\n\r"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    const data = [
      pasteColumns,
      ...rows
        .filter(hasBulkContent)
        .map((r) => [
          categories[r.category as Entry["category"]]?.label || r.category,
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
        ["\uFEFF" + data.map((row) => row.map(quote).join("\t")).join("\n")],
        { type: "text/tab-separated-values;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "커리어노트-입력중.tsv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submit = async () => {
    if (lock.current) return;
    setChecked(true);
    if (!review.valid) {
      setReviewing(false);
      setError(review.globalError || "표시된 오류를 수정해 주세요.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(rows);
      setRows([blankBulkRow()]);
      setPaste("");
      setChecked(false);
      setReviewing(false);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="bulk-shell">
      <Modal
        title="기록 한 번에 추가"
        onClose={() => {
          if (!lock.current) onClose();
        }}
      >
        <div className="bulk-content" aria-busy={busy}>
          <h3 ref={heading} tabIndex={-1}>
            {reviewing
              ? "저장할 기록을 확인해 주세요"
              : "여러 기록을 한곳에서 입력하세요"}
          </h3>
          <p className="muted">
            {reviewing
              ? `${review.entries.length}건을 내 기록에 추가합니다. 기존 기록은 그대로 유지됩니다.`
              : "직접 입력하거나 Excel·Google Sheets에서 복사한 표를 붙여넣으세요. 최대 100건."}
          </p>
          <p className="bulk-note">
            교수자에게 자동 제출되지 않습니다. 닫아도 이 화면에서는 입력이
            유지됩니다. 새로고침 전에는 ‘입력 내용 보관’을 이용해 주세요.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <fieldset disabled={busy} className="bulk-fieldset">
            {!reviewing && (
              <>
                <div className="bulk-tools">
                  <button className="button" onClick={add}>
                    <Plus size={17} /> 행 추가
                  </button>
                  <button
                    className="button"
                    aria-expanded={pasteOpen}
                    onClick={() => setPasteOpen(!pasteOpen)}
                  >
                    <ClipboardPaste size={17} /> 표 붙여넣기
                  </button>
                  <button
                    className="button"
                    disabled={!rows.some(hasBulkContent)}
                    onClick={downloadDraft}
                  >
                    <Download size={17} /> 입력 내용 보관
                  </button>
                </div>
                {pasteOpen && (
                  <section className="bulk-paste">
                    <h4>복사한 표를 붙여넣으세요</h4>
                    <p>열 순서: {pasteColumns.join(" → ")}</p>
                    <p>
                      날짜는 YYYY-MM-DD, 점수·시간은 숫자만 입력합니다. 종료일에
                      ‘진행 중’을 쓸 수 있습니다. 자격증·어학·수상은 종료일을
                      비워 두세요. 학력·어학은 세부종류도 입력해 주세요.
                    </p>
                    <label htmlFor="bulk-paste-text">
                      표 내용 (탭으로 구분된 여러 행)
                    </label>
                    <textarea
                      id="bulk-paste-text"
                      rows={5}
                      value={paste}
                      maxLength={300000}
                      onChange={(e) => setPaste(e.target.value)}
                      placeholder={
                        "공인외국어\tTOEIC\tETS\t2026-03-15\t\t850\tTOEIC\n봉사활동\t환경정화\t가상 기관\t2026-05-10\t2026-05-10\t12"
                      }
                    />
                    <button className="button primary" onClick={importPaste}>
                      입력 목록에 추가
                    </button>
                    <p>
                      붙여넣기는 AI를 사용하지 않으며, 아직 서버에 저장하지
                      않습니다.
                    </p>
                  </section>
                )}
                <div className="bulk-rows">
                  {rows.map((r, index) => {
                    const cat = categories[r.category as Entry["category"]];
                    const message = checked ? review.errors[r.id] : "";
                    return (
                      <fieldset
                        className={"bulk-row" + (message ? " has-error" : "")}
                        key={r.id}
                        aria-describedby={message ? `error-${r.id}` : undefined}
                      >
                        <legend>{index + 1}번 기록</legend>
                        <div className="bulk-row-main">
                          <label>
                            종류
                            <select
                              value={r.category}
                              onChange={(e) =>
                                update(r.id, {
                                  category: e.target.value,
                                  subtype: "",
                                  value: "",
                                  scale: "",
                                  end: "",
                                  ongoing: false,
                                })
                              }
                            >
                              {!cat && (
                                <option value={r.category}>
                                  {r.category || "종류 선택"}
                                </option>
                              )}
                              {Object.entries(categories).map(([key, c]) => (
                                <option key={key} value={key}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            활동명
                            <input
                              maxLength={100}
                              value={r.title}
                              onChange={(e) =>
                                update(r.id, { title: e.target.value })
                              }
                              placeholder="활동 또는 자격증 이름"
                            />
                          </label>
                          <label>
                            기관 / 소속
                            <input
                              maxLength={100}
                              value={r.organization}
                              onChange={(e) =>
                                update(r.id, { organization: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            {cat?.point ? "취득 / 응시 / 수상일" : "시작일"}
                            <input
                              type="date"
                              value={r.start}
                              onChange={(e) =>
                                update(r.id, { start: e.target.value })
                              }
                            />
                          </label>
                          {!cat?.point && (
                            <label>
                              종료일
                              <input
                                type="date"
                                disabled={r.ongoing}
                                value={r.end}
                                onChange={(e) =>
                                  update(r.id, { end: e.target.value })
                                }
                              />
                            </label>
                          )}
                          <button
                            className="button bulk-remove"
                            aria-label={`${index + 1}번 기록 삭제`}
                            onClick={() =>
                              setRows((current) =>
                                current.filter((x) => x.id !== r.id),
                              )
                            }
                          >
                            <Trash2 size={17} />
                            <span>행 삭제</span>
                          </button>
                        </div>
                        <div className="bulk-row-extra">
                          {!cat?.point && (
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={r.ongoing}
                                onChange={(e) =>
                                  update(r.id, {
                                    ongoing: e.target.checked,
                                    end: "",
                                  })
                                }
                              />
                              진행 중 / 재학 중
                            </label>
                          )}
                          {["language", "education"].includes(r.category) && (
                            <label>
                              {r.category === "education"
                                ? "학력 구분"
                                : "시험 종류"}
                              <select
                                value={r.subtype}
                                onChange={(e) =>
                                  update(r.id, { subtype: e.target.value })
                                }
                              >
                                <option value="">선택해 주세요</option>
                                {(r.category === "education"
                                  ? ["고등학교", "대학교"]
                                  : [
                                      "TOEIC",
                                      "TOEFL",
                                      "IELTS",
                                      "JLPT",
                                      "HSK",
                                      "기타",
                                    ]
                                )
                                  .concat(
                                    r.subtype &&
                                      !(
                                        r.category === "education"
                                          ? ["고등학교", "대학교"]
                                          : [
                                              "TOEIC",
                                              "TOEFL",
                                              "IELTS",
                                              "JLPT",
                                              "HSK",
                                              "기타",
                                            ]
                                      ).includes(r.subtype)
                                      ? [r.subtype]
                                      : [],
                                  )
                                  .map((s) => (
                                    <option key={s}>{s}</option>
                                  ))}
                              </select>
                            </label>
                          )}
                          {[
                            "language",
                            "education",
                            "volunteer",
                            "training",
                          ].includes(r.category) && (
                            <label>
                              {r.category === "education"
                                ? "학점"
                                : r.category === "language"
                                  ? "점수"
                                  : "시간"}
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                value={r.value}
                                onChange={(e) =>
                                  update(r.id, { value: e.target.value })
                                }
                                placeholder="미입력은 빈칸"
                              />
                            </label>
                          )}
                          {r.category === "education" && (
                            <label>
                              학점 만점
                              <select
                                value={r.scale}
                                onChange={(e) =>
                                  update(r.id, { scale: e.target.value })
                                }
                              >
                                <option value="">선택해 주세요</option>
                                {["4", "4.3", "4.5"].map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                              </select>
                            </label>
                          )}
                          <details>
                            <summary>
                              상세 내용{r.description ? " (입력됨)" : ""}
                            </summary>
                            <label>
                              상세 내용
                              <textarea
                                rows={2}
                                maxLength={2000}
                                value={r.description}
                                onChange={(e) =>
                                  update(r.id, { description: e.target.value })
                                }
                              />
                            </label>
                          </details>
                        </div>
                        {message && (
                          <p className="error" id={`error-${r.id}`}>
                            {message}
                          </p>
                        )}
                      </fieldset>
                    );
                  })}
                </div>
              </>
            )}
            {reviewing && (
              <ol className="bulk-review">
                {review.entries.map((e) => (
                  <li key={e.id}>
                    <strong>{e.title}</strong>
                    <span>
                      {categories[e.category].label} ·{" "}
                      {e.organization || "기관 미입력"}
                    </span>
                    <span>
                      {e.start}
                      {e.ongoing ? " ~ 진행 중" : e.end ? ` ~ ${e.end}` : ""}
                      {e.value !== null
                        ? ` · ${e.value}${e.category === "education" ? ` / ${e.scale}` : e.category === "language" ? "점" : "시간"}`
                        : ""}
                    </span>
                    {e.subtype && <span>{e.subtype}</span>}
                    {e.description && <p>{e.description}</p>}
                  </li>
                ))}
              </ol>
            )}
          </fieldset>
          <div className="bulk-footer">
            <p role="status">
              {review.entries.length}건 입력
              {checked && Object.keys(review.errors).length
                ? ` · ${Object.keys(review.errors).length}건 확인 필요`
                : ""}
              {checked && review.globalError ? ` · ${review.globalError}` : ""}
            </p>
            <div className="bulk-tools">
              {reviewing && (
                <button
                  disabled={busy}
                  className="button"
                  onClick={() => setReviewing(false)}
                >
                  <ArrowLeft size={17} /> 수정하기
                </button>
              )}
              <button
                className="button primary"
                disabled={busy}
                onClick={
                  reviewing
                    ? submit
                    : () => {
                        setChecked(true);
                        setError("");
                        if (paste.trim()) {
                          setPasteOpen(true);
                          setError(
                            "붙여넣은 표를 먼저 입력 목록에 추가하거나, 표 내용 칸을 비워 주세요.",
                          );
                        } else if (review.valid) setReviewing(true);
                        else
                          setError(
                            review.globalError ||
                              "오류가 표시된 기록을 수정해 주세요.",
                          );
                      }
                }
              >
                <Check size={17} />
                {busy
                  ? "저장 중…"
                  : reviewing
                    ? `${review.entries.length}건 한 번에 저장`
                    : "입력 확인하기"}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
