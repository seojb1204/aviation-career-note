import { useState, type FormEvent } from "react";
import { useEntryDraft } from "./useEntryDraft";
import type { Backend } from "./backend";
import { X, Save, Trash2 } from "lucide-react";
import {
  categories,
  today,
  validateEntry,
  type Entry,
  type Profile,
  type Metric,
  type Criteria,
  type Category,
} from "./domain";
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Tab") {
            const nodes = e.currentTarget.querySelectorAll<HTMLElement>(
              'button,input,select,textarea,summary,a[href],[tabindex="0"]',
            );
            const visible = Array.from(nodes).filter(
              (el) =>
                el.getClientRects().length && !el.hasAttribute("disabled"),
            );
            const first = visible[0],
              last = visible[visible.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <header>
          <h2>{title}</h2>
          <button
            autoFocus
            className="icon-button"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={21} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function EntryForm({
  entry,
  entries,
  onSave,
  onClose,
  onDelete,
  draftKey = "demo",
  draftBackend,
  onLatest,
}: {
  onLatest?: () => Promise<import("./domain").Career>;
  draftKey?: string;
  draftBackend?: Pick<Backend, "loadEditing" | "saveEditing">;
  entry: Entry;
  entries: Entry[];
  onSave: (e: Entry) => Promise<void>;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [e, set] = useState(entry);
  const draft = useEntryDraft(draftKey, draftBackend, e, entries, set);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [latestEntry, setLatestEntry] = useState<Entry | null | undefined>(
    undefined,
  );
  const point = categories[e.category].point;
  const update = (key: keyof Entry, value: unknown) =>
    set({ ...e, [key]: value });
  const handle = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = {
      ...e,
      value: ["education", "language", "volunteer", "training"].includes(e.category) ? (e.value ?? 0) : e.value,
      // Persist the same default that the grade-scale selector displays.
      scale: e.category === "education" ? (e.scale ?? 4.5) : e.scale,
      title: e.title.trim(),
      organization: e.organization.trim(),
      end: point ? "" : e.end,
      ongoing: point ? false : e.ongoing,
    };
    const error = validateEntry(normalized, entries);
    if (error) {
      setError(error);
      return;
    }
    setBusy(true);
    try {
      await draft.beforeSave();
      await onSave(normalized);
      await draft.clear();
      onClose();
    } catch (err) {
      draft.failed();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={
        entries.some((x) => x.id === e.id)
          ? "커리어 기록 수정"
          : "새로운 커리어 기록"
      }
      onClose={onClose}
    >
      <form onSubmit={handle}>
        {draft.notice}
        {error && onLatest && (
          <button
            type="button"
            className="button"
            onClick={async () => {
              try {
                const latest = await onLatest();
                setLatestEntry(
                  latest.entries.find((x) => x.id === e.id) || null,
                );
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            최신 기록과 비교
          </button>
        )}
        {latestEntry !== undefined && (
          <section className="editor-recovery">
            <h3>최신 저장 기록</h3>
            <p>
              {latestEntry
                ? `${latestEntry.title} · ${latestEntry.start} · ${latestEntry.value ?? ""}`
                : "삭제된 기록"}
            </p>
            <p>{latestEntry?.description}</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                draft.rebase(latestEntry);
                setLatestEntry(undefined);
                setError("내 입력을 확인한 뒤 저장해 주세요.");
              }}
            >
              내 입력 선택 후 계속 검토
            </button>
            {latestEntry && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  draft.rebase(latestEntry);
                  set(latestEntry);
                  setLatestEntry(undefined);
                  setError("");
                }}
              >
                최신 기록 선택
              </button>
            )}
          </section>
        )}
        <fieldset disabled={!draft.ready || busy} className="bulk-fieldset">
          <div className="form-grid">
            <label>
              활동 종류
              <select
                value={e.category}
                onChange={(event) =>
                  set({
                    ...e,
                    category: event.target.value as Category,
                    subtype: "",
                    value: null,
                    scale: null,
                  })
                }
              >
                {Object.entries(categories).map(([key, c]) => (
                  <option key={key} value={key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {e.category === "education" ? "학교명" : "활동명"}
              <input
                required
                maxLength={100}
                value={e.title}
                onChange={(event) => update("title", event.target.value)}
                placeholder="활동 또는 자격증 이름"
              />
            </label>
            <label>
              기관 / 소속
              <input
                maxLength={100}
                value={e.organization}
                onChange={(event) => update("organization", event.target.value)}
              />
            </label>
            {e.category === "education" && (
              <label>
                학력 구분
                <select
                  required
                  value={e.subtype}
                  onChange={(event) => update("subtype", event.target.value)}
                >
                  <option value="">선택해 주세요</option>
                  <option>고등학교</option>
                  <option>대학교</option>
                </select>
              </label>
            )}
            {e.category === "language" && (
              <label>
                시험 종류
                <select
                  required
                  value={e.subtype}
                  onChange={(event) => update("subtype", event.target.value)}
                >
                  <option value="">선택해 주세요</option>
                  <option>TOEIC</option>
                  <option>TOEFL</option>
                  <option>IELTS</option>
                  <option>JLPT</option>
                  <option>HSK</option>
                  <option>기타</option>
                </select>
              </label>
            )}
            <label>
              {point ? "취득 / 응시 / 수상일" : "시작일"}
              <input
                required
                type="date"
                aria-label={point ? "날짜" : "시작일"}
                value={e.start}
                onChange={(event) => update("start", event.target.value)}
              />
              <button
                type="button"
                className="text-button"
                onClick={() => update("start", today())}
              >
                오늘
              </button>
            </label>
            {!point && (
              <>
                <label>
                  종료일
                  <input
                    required={!e.ongoing}
                    disabled={e.ongoing}
                    type="date"
                    value={e.end}
                    onChange={(event) => update("end", event.target.value)}
                  />
                </label>
                <label className="check full">
                  <input
                    type="checkbox"
                    checked={e.ongoing}
                    onChange={(event) =>
                      update("ongoing", event.target.checked)
                    }
                  />
                  현재 진행 중 / 재학 중
                </label>
              </>
            )}
            {["education", "language", "volunteer", "training"].includes(
              e.category,
            ) && (
              <label>
                {e.category === "education"
                  ? "학점"
                  : e.category === "language"
                    ? "성적 (숫자)"
                    : e.category === "volunteer"
                      ? "봉사 시간"
                      : "교육 시간"}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={e.value ?? ""}
                  onChange={(event) =>
                    update(
                      "value",
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                    )
                  }
                  placeholder="0"
                />
              </label>
            )}
            {e.category === "education" && (
              <label>
                학점 만점
                <select
                  value={e.scale ?? 4.5}
                  onChange={(event) =>
                    update("scale", Number(event.target.value))
                  }
                >
                  <option value="4.5">4.5</option>
                  <option value="4.3">4.3</option>
                  <option value="4">4.0</option>
                </select>
              </label>
            )}
            <label className="full">
              상세 내용
              <textarea
                rows={3}
                maxLength={2000}
                value={e.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="예: 안내 담당으로 방문객 30명을 응대했고, 상황별 설명 방법을 배웠습니다."
              />
            </label>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <footer className="modal-actions">
            {onDelete &&
              (deleting ? (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onDelete(e.id);
                      onClose();
                    } catch (err) {
                      setError((err as Error).message);
                      setBusy(false);
                    }
                  }}
                >
                  이 기록 삭제 확인
                </button>
              ) : (
                <button
                  type="button"
                  className="text-button danger"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 size={16} />
                  삭제
                </button>
              ))}
            <button type="button" className="button" onClick={onClose}>
              취소
            </button>
            <button className="button primary" disabled={busy}>
              <Save size={16} />
              {busy ? "저장 중" : "기록 저장"}
            </button>
          </footer>
        </fieldset>{" "}
      </form>
    </Modal>
  );
}
export function ProfileForm({
  profile,
  onSave,
}: {
  profile: Profile;
  onSave: (p: Profile) => Promise<void>;
}) {
  const [p, set] = useState(profile);
  const [message, msg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSave(p);
          msg("기본 정보를 저장했습니다.");
        } catch (error) {
          msg((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="form-grid">
        {(
          [
            ["name", "이름"],
            ["studentId", "학번"],
            ["department", "학과"],
            ["grade", "학년"],
            ["email", "이메일"],
            ["phone", "연락처"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              required={key === "name" || key === "studentId"}
              type={key === "email" ? "email" : "text"}
              maxLength={100}
              value={p[key]}
              onChange={(e) => set({ ...p, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="form-footer">
        <p role="status">{message}</p>
        <button className="button primary" disabled={busy}>
          기본 정보 저장
        </button>
      </div>
    </form>
  );
}
export function CriteriaForm({
  criteria,
  onSave,
}: {
  criteria: Criteria;
  onSave: (c: Criteria) => Promise<void>;
}) {
  const [metrics, set] = useState<Metric[]>(structuredClone(criteria.metrics));
  const [msg, message] = useState("");
  const [busy, setBusy] = useState(false);
  const update = (id: string, k: keyof Metric, v: unknown) =>
    set(metrics.map((m) => (m.id === id ? { ...m, [k]: v } : m)));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (metrics.length < 3) {
          message("레이더 차트에는 평가 항목이 3개 이상 필요합니다.");
          return;
        }
        if (
          new Set(metrics.map((m) => m.name.trim())).size !== metrics.length
        ) {
          message("평가 항목명은 서로 달라야 합니다.");
          return;
        }
        setBusy(true);
        try {
          await onSave({ ...criteria, version: crypto.randomUUID(), metrics });
          message(
            "새 평가 기준을 저장했습니다. 이전 제출본의 기준은 유지됩니다.",
          );
        } catch (error) {
          message((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="criteria-list">
        {metrics.map((m) => (
          <div className="criterion" key={m.id}>
            <div className="form-grid">
              <label>
                평가 항목명
                <input
                  required
                  maxLength={40}
                  value={m.name}
                  onChange={(e) => update(m.id, "name", e.target.value)}
                />
              </label>
              <label>
                교수자 목표
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={m.target ?? ""}
                  onChange={(e) =>
                    update(
                      m.id,
                      "target",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
              </label>
              <label>
                합격자 평균
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={m.accepted ?? ""}
                  placeholder="확보한 데이터만 입력"
                  onChange={(e) =>
                    update(
                      m.id,
                      "accepted",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
              </label>
            </div>
            <details className="criteria-advanced">
              <summary>고급 설정</summary>
              <div className="form-grid">
                {" "}
                <label>
                  데이터 출처
                  <select
                    value={m.source}
                    onChange={(e) => update(m.id, "source", e.target.value)}
                  >
                    {Object.entries(categories).map(([k, c]) => (
                      <option value={k} key={k}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  집계 방식
                  <select
                    value={m.aggregation}
                    onChange={(e) =>
                      update(m.id, "aggregation", e.target.value)
                    }
                  >
                    <option value="count">건수</option>
                    <option value="sum">수치 합계</option>
                    <option value="max">최고 수치</option>
                    <option value="average">입력값 평균</option>
                    <option value="months">기간 합집합 (개월)</option>
                  </select>
                </label>
                <label>
                  단위
                  <input
                    required
                    maxLength={30}
                    value={m.unit}
                    onChange={(e) => update(m.id, "unit", e.target.value)}
                  />
                </label>
                <label>
                  세부 구분 필터
                  <input
                    value={m.subtype}
                    maxLength={50}
                    placeholder="예: TOEIC, 대학교 / 빈칸은 전체"
                    onChange={(e) => update(m.id, "subtype", e.target.value)}
                  />
                </label>
              </div>{" "}
              <button
                type="button"
                className="text-button danger"
                disabled={metrics.length <= 3}
                onClick={() => set(metrics.filter((x) => x.id !== m.id))}
              >
                <Trash2 size={16} />
                항목 삭제
              </button>
            </details>{" "}
          </div>
        ))}
      </div>
      <div className="form-footer">
        <button
          type="button"
          className="button"
          onClick={() =>
            set([
              ...metrics,
              {
                id: crypto.randomUUID(),
                name: "",
                source: "training",
                aggregation: "sum",
                unit: "시간",
                target: null,
                accepted: null,
                subtype: "",
              },
            ])
          }
        >
          평가 항목 추가
        </button>
        <button className="button primary" disabled={busy}>
          {busy ? "저장 중" : "평가 기준 저장"}
        </button>
      </div>
      <p role="status">{msg}</p>
    </form>
  );
}
