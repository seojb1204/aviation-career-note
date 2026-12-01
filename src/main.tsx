import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
const AccountGate = lazy(() => import("./AccountGate"));
const HttpAccountGate = lazy(() => import('./HttpAccountGate'));
const hasServerConfig = Boolean(
  import.meta.env.VITE_SUPABASE_URL ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main>
        <h1>화면을 불러오지 못했습니다.</h1>
        <p>
          새로고침 후 다시 시도해 주세요. 저장된 데이터는 자동으로 삭제하지
          않습니다.
        </p>
        <button onClick={() => location.reload()}>새로고침</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Boundary>
      <Suspense
        fallback={
          <main>
            <p>연결 준비 중…</p>
          </main>
        }
      >
        {import.meta.env.VITE_API_MODE === 'http' ? <HttpAccountGate /> : hasServerConfig ? <AccountGate /> : <App />}
      </Suspense>
    </Boundary>
  </React.StrictMode>,
);
