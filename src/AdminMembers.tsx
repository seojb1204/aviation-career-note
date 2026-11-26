import { useEffect, useRef, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import type { Backend, Member } from "./backend";
import { Modal } from "./Forms";
type Change = { role: "student" | "teacher"; active: boolean };
export default function AdminMembers({
  backend,
}: {
  backend: Pick<Backend, "listMembers" | "updateMember">;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Change>>({});
  const [pending, setPending] = useState<{
    member: Member;
    change: Change;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false),
    [search, setSearch] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const lock = useRef(false);
  const load = async (after?: string) => {
    setLoading(true);
    setError("");
    try {
      const rows = await backend.listMembers(after);
      setMembers((current) =>
        after
          ? [
              ...new Map(
                [...current, ...rows].map((m) => [m.user_id, m]),
              ).values(),
            ]
          : rows,
      );
      if (!after) setDrafts({});
      setMore(rows.length === 50);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, [backend]);
  const commit = async () => {
    if (!pending || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await backend.updateMember(
        pending.member,
        pending.change.role,
        pending.change.active,
      );
      setNotice(
        `${pending.member.email} 계정 변경을 저장했습니다. 해당 사용자는 서버 새로고침 또는 재로그인하면 새 역할 화면을 볼 수 있습니다.`,
      );
      setPending(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  const visible = members.filter((m) =>
    m.email.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="admin-members">
      <p>
        같은 학과의 학생·교수자 계정을 관리합니다. 사용 중지는 서버 접근을
        차단하며 기록을 삭제하지 않습니다. 학생의 미제출 기록은 관리자도 볼 수
        없습니다.
      </p>
      <div className="admin-toolbar">
        <label>
          불러온 계정에서 이메일 검색
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="이메일 검색"
          />
        </label>
        <button
          className="button"
          disabled={loading || busy}
          onClick={() => void load()}
        >
          <RefreshCw size={17} />
          목록 새로고침
        </button>
      </div>
      {notice && (
        <p role="status" className="admin-notice">
          {notice}
        </p>
      )}
      {error && !pending && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className="muted" role="status">
        {loading
          ? "계정을 불러오는 중…"
          : `불러온 계정 ${members.length}개 · 표시 ${visible.length}개`}
      </p>
      <div className="admin-list">
        {visible.map((m) => {
          const change = drafts[m.user_id] || {
            role: m.role === "teacher" ? "teacher" : "student",
            active: m.active,
          };
          const update = (patch: Partial<Change>) =>
            setDrafts((current) => ({
              ...current,
              [m.user_id]: { ...change, ...patch },
            }));
          return (
            <article className="admin-account" key={m.user_id}>
              <div className="admin-email">
                <strong>{m.email || "이메일 없음"}</strong>
                <span>{m.active ? "사용 중" : "사용 중지"}</span>
              </div>
              {m.role === "admin" ? (
                <p className="admin-protected">
                  <ShieldCheck size={17} />
                  관리자 · 보호된 계정
                </p>
              ) : (
                <>
                  <label>
                    역할
                    <select
                      aria-label={`${m.email} 역할`}
                      disabled={busy || loading}
                      value={change.role}
                      onChange={(e) =>
                        update({ role: e.target.value as Change["role"] })
                      }
                    >
                      <option value="student">학생</option>
                      <option value="teacher">교수자</option>
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      aria-label={`${m.email} 사용 허용`}
                      checked={change.active}
                      disabled={busy || loading}
                      onChange={(e) => update({ active: e.target.checked })}
                    />
                    사용 허용
                  </label>
                  <button
                    className="button"
                    disabled={
                      busy ||
                      loading ||
                      (change.role === m.role && change.active === m.active)
                    }
                    onClick={() => {
                      setError("");
                      setPending({ member: m, change: { ...change } });
                    }}
                  >
                    변경 검토
                  </button>
                </>
              )}
            </article>
          );
        })}
      </div>
      {!loading && !visible.length && (
        <p>표시할 계정이 없습니다. 가입자는 Google 로그인 후 나타납니다.</p>
      )}
      {more && (
        <button
          className="button"
          disabled={loading || busy}
          onClick={() => void load(members.at(-1)?.user_id)}
        >
          계정 50개 더 보기
        </button>
      )}
      {pending && (
        <Modal
          title="계정 변경 확인"
          onClose={() => {
            if (!lock.current) setPending(null);
          }}
        >
          <div className="detail admin-confirm">
            <strong>{pending.member.email}</strong>
            <p>
              역할: {pending.member.role === "teacher" ? "교수자" : "학생"} →{" "}
              {pending.change.role === "teacher" ? "교수자" : "학생"}
            </p>
            <p>
              사용 상태: {pending.member.active ? "허용" : "중지"} →{" "}
              {pending.change.active ? "허용" : "중지"}
            </p>
            <p>
              {!pending.change.active
                ? "이 계정의 서버 접근이 차단됩니다. 기록은 보존되며 다시 사용 허용으로 바꿀 수 있습니다."
                : pending.change.role === "teacher"
                  ? "교수자는 같은 학과의 제출본을 조회하고 평가 기준을 관리할 수 있습니다."
                  : "학생은 본인의 기록을 작성하고 제출할 수 있습니다."}
            </p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                className="button"
                disabled={busy}
                onClick={() => setPending(null)}
              >
                취소
              </button>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void commit()}
              >
                {busy ? "변경 중…" : "변경 적용"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
