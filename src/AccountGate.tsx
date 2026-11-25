import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Plane, LogIn, RefreshCw } from "lucide-react";
import App from "./App";
import {
  client,
  configIncomplete,
  createBackend,
  type Workspace,
} from "./backend";
import "./style.css";
const backend = client ? createBackend(client) : null;
function AuthScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await client!.auth.signInWithPassword({
        email,
        password,
      });
      if (error)
        setError(
          "로그인하지 못했습니다. 이메일·비밀번호와 이메일 인증 상태를 확인해 주세요.",
        );
    } catch {
      setError("서버에 연결할 수 없습니다. 연결 상태를 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="account-page">
      <section className="account-card">
        <div className="account-brand">
          <Plane size={28} />
          <strong>커리어노트</strong>
        </div>
        <h1>나의 성장을 이어서 기록하세요.</h1>
        <p>발급받은 학생·교수자 테스트 계정으로 로그인하세요.</p>
        <form onSubmit={login}>
          <label>
            이메일
            <input
              autoComplete="username"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            비밀번호
            <input
              autoComplete="current-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary full" disabled={busy}>
            <LogIn size={17} />
            {busy ? "로그인 중" : "로그인"}
          </button>
        </form>
        <div className="notice">
          가상 데이터 검증 단계입니다. 실제 학생 개인정보를 입력하지 마세요.
          계정 발급·비밀번호 초기화는 담당자에게 요청하세요.
        </div>
      </section>
    </div>
  );
}
function ServerWorkspace({ user }: { user: User }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setWorkspace(null);
    setError("");
    backend!
      .load()
      .then((result) => {
        if (current && result.userId === user.id) setWorkspace(result);
      })
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [user.id, attempt]);
  if (workspace)
    return (
      <App
        key={user.id + ":" + attempt}
        remote={{
          backend: backend!,
          workspace,
          onRefresh: () => setAttempt((a) => a + 1),
        }}
      />
    );
  return (
    <div className="account-page">
      <section className="account-card">
        <h1>{loading ? "내 커리어 불러오는 중" : "연결을 확인해 주세요"}</h1>
        <p role="status">
          {loading ? "접근 권한과 저장된 정보를 확인하고 있습니다." : error}
        </p>
        {!loading && (
          <div className="heading-actions">
            <button className="button" onClick={() => setAttempt((a) => a + 1)}>
              <RefreshCw size={16} />
              다시 확인
            </button>
            <button
              className="button"
              onClick={async () => {
                try {
                  await backend!.signOut();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              로그아웃
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
export default function AccountGate() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!client) return;
    let active = true;
    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (active) {
          setUser(error ? null : data.session?.user || null);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setReady(true);
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      setReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  if (configIncomplete)
    return (
      <div className="account-page">
        <section className="account-card">
          <h1>서버 연결 설정을 확인해 주세요.</h1>
          <p>
            서버 주소와 공개용 키가 모두 설정되지 않았습니다. 관리자에게 문의해
            주세요.
          </p>
        </section>
      </div>
    );
  if (!client) return <App />;
  if (!ready)
    return (
      <div className="account-page">
        <p>로그인 상태 확인 중…</p>
      </div>
    );
  return user ? <ServerWorkspace key={user.id} user={user} /> : <AuthScreen />;
}
