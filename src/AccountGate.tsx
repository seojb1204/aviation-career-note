import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Plane, LogIn, RefreshCw } from "lucide-react";
import App from "./App";
import {
  client,
  configIncomplete,
  createBackend,
  MembershipRequiredError,
  type Workspace,
} from "./backend";
import {
  cleanAuthCallbackUrl,
  loginErrorMessage,
  readAuthCallback,
  startGoogleSignIn,
} from "./auth";
import "./style.css";
const backend = client ? createBackend(client) : null;

function AuthScreen({
  initialError,
  onDemo,
}: {
  initialError: string;
  onDemo: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const googleLogin = async () => {
    setBusy(true);
    setError("");
    try {
      await startGoogleSignIn(client!, window.location.href);
    } catch (e) {
      setError(loginErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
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
    <main className="account-page">
      <section className="account-card">
        <div className="account-brand">
          <Plane size={28} />
          <strong>커리어노트</strong>
        </div>
        <h1>나의 성장을 이어서 기록하세요.</h1>
        <p>Google 계정으로 시작하고, 어디서든 내 기록을 이어서 확인하세요.</p>
        <button
          className="button google-login full"
          onClick={googleLogin}
          disabled={busy}
        >
          <LogIn size={19} />
          {busy ? "로그인 연결 중…" : "Google로 계속하기"}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="account-hint">
          처음 로그인하면 학생 계정으로 시작합니다. 교수자 권한은 담당자가
          별도로 등록합니다.
        </p>
        <details className="account-email">
          <summary>발급받은 이메일 계정으로 로그인</summary>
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
            <button className="button primary full" disabled={busy}>
              {busy ? "로그인 중" : "이메일로 로그인"}
            </button>
          </form>
        </details>
        <div className="account-steps">
          <h2>학생은 이렇게 사용해요</h2>
          <ol>
            <li>Google 로그인으로 내 공간을 만듭니다.</li>
            <li>커리어 기록에서 기본 정보와 활동을 입력하고 저장합니다.</li>
            <li>내 대시보드·타임라인·역량 비교에서 기록을 확인합니다.</li>
            <li>교수자에게 공유할 때만 동의 후 제출합니다.</li>
          </ol>
        </div>
        <div className="notice">
          가상 데이터 검증 단계입니다. 실제 학생 개인정보를 입력하지 마세요.
          같은 Google 계정으로 다시 로그인하면 저장한 기록을 불러옵니다.
        </div>
        <button className="text-button account-demo" onClick={onDemo}>
          로그인 없이 가상 데이터 둘러보기
        </button>
      </section>
    </main>
  );
}

function ServerWorkspace({ user }: { user: User }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [membershipIssue, setMembershipIssue] = useState<
    "pending" | "inactive" | null
  >(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setWorkspace(null);
    setError("");
    setMembershipIssue(null);
    backend!
      .load()
      .then((result) => {
        if (current && result.userId === user.id) setWorkspace(result);
      })
      .catch((e) => {
        if (current) {
          setError(e.message);
          if (e instanceof MembershipRequiredError)
            setMembershipIssue(e.inactive ? "inactive" : "pending");
        }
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
    <main className="account-page">
      <section className="account-card">
        <h1>
          {loading
            ? "내 커리어 불러오는 중"
            : membershipIssue === "inactive"
              ? "계정 사용이 중지되어 있어요"
              : membershipIssue === "pending"
                ? "학생 계정 등록을 확인해 주세요"
                : "연결을 확인해 주세요"}
        </h1>
        <p role="status">
          {loading ? "접근 권한과 저장된 정보를 확인하고 있습니다." : error}
        </p>
        {!loading && (
          <>
            <p className="account-email-address">로그인 계정: {user.email}</p>
            <div className="heading-actions">
              <button
                className="button"
                onClick={() => setAttempt((a) => a + 1)}
              >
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
                다른 계정으로 로그인
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

export default function AccountGate() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    if (!client) return;
    const auth = client.auth;
    let active = true;
    let initialized = false;
    const callback = readAuthCallback(window.location.href);
    const restore = async () => {
      try {
        // Supabase exchanges the PKCE code once during initialization.
        const init = await auth.initialize();
        if (init.error) throw init.error;
        if (callback.error) {
          if (active) setAuthError(callback.error);
          return;
        }
        const { data, error } = await auth.getSession();
        if (error) throw error;
        if (callback.hasCode && !data.session)
          throw Error("pkce callback session missing");
        if (active) setUser(data.session?.user || null);
      } catch (e) {
        if (active) {
          setUser(null);
          setAuthError(callback.error || loginErrorMessage(e));
        }
      } finally {
        if (active) {
          window.history.replaceState(
            window.history.state,
            "",
            cleanAuthCallbackUrl(window.location.href),
          );
          initialized = true;
          setReady(true);
        }
      }
    };
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (active && initialized && event !== "INITIAL_SESSION") {
        setUser(session?.user || null);
        setAuthError("");
        setDemo(false);
      }
    });
    void restore();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  if (configIncomplete)
    return (
      <main className="account-page">
        <section className="account-card">
          <h1>서버 연결 설정을 확인해 주세요.</h1>
          <p>
            서버 주소와 공개용 키가 모두 설정되지 않았습니다. 관리자에게 문의해
            주세요.
          </p>
        </section>
      </main>
    );
  if (!client) return <App />;
  if (!ready)
    return (
      <main className="account-page">
        <p role="status">로그인 상태 확인 중…</p>
      </main>
    );
  if (user) return <ServerWorkspace key={user.id} user={user} />;
  if (demo)
    return (
      <>
        <div className="demo-return">
          <span>
            이 브라우저에서만 사용하는 가상 데이터 체험입니다. 계정 기록과
            별개입니다.
          </span>
          <button className="button" onClick={() => setDemo(false)}>
            로그인 화면으로
          </button>
        </div>
        <App />
      </>
    );
  return <AuthScreen initialError={authError} onDemo={() => setDemo(true)} />;
}
