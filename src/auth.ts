import type { SupabaseClient } from "@supabase/supabase-js";

export function googleSignInOptions(currentUrl: string) {
  const url = new URL(currentUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" && !(local && url.protocol === "http:"))
  ) {
    throw Error("안전한 사이트 주소에서 다시 로그인해 주세요.");
  }
  return {
    provider: "google" as const,
    options: {
      redirectTo: `${url.origin}/`,
      queryParams: { prompt: "select_account" },
    },
  };
}

export async function startGoogleSignIn(
  client: SupabaseClient,
  currentUrl: string,
) {
  const { error } = await client.auth.signInWithOAuth(
    googleSignInOptions(currentUrl),
  );
  if (error) throw error;
}

export function loginErrorMessage(error: unknown) {
  const item = error as { code?: string; message?: string } | null;
  const code = `${item?.code || ""} ${item?.message || ""}`;
  if (/access_denied|user_cancelled/.test(code))
    return "Google 로그인이 취소됐습니다. 원할 때 다시 로그인할 수 있습니다.";
  if (/provider.*(disabled|not enabled)|Unsupported provider/i.test(code))
    return "Google 로그인 연결 설정을 확인 중입니다. 잠시 후 다시 시도해 주세요.";
  if (/pkce|flow_state|code_verifier|expired|invalid_grant/i.test(code))
    return "로그인 요청이 만료됐거나 다른 브라우저에서 열렸습니다. 이 화면에서 Google 로그인을 다시 시작해 주세요.";
  return "로그인을 완료하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.";
}

const callbackKeys = [
  "code",
  "error",
  "error_code",
  "error_description",
  "state",
  "flow_id",
  "access_token",
  "refresh_token",
  "provider_token",
  "provider_refresh_token",
  "expires_in",
  "expires_at",
  "token_type",
  "type",
];
export function readAuthCallback(currentUrl: string) {
  const url = new URL(currentUrl);
  const hash = new URLSearchParams(url.hash.slice(1));
  const error = url.searchParams.get("error") || hash.get("error");
  return {
    hasCode: url.searchParams.has("code"),
    error: error ? loginErrorMessage({ code: error }) : null,
  };
}
export function cleanAuthCallbackUrl(currentUrl: string) {
  const url = new URL(currentUrl);
  for (const key of callbackKeys) url.searchParams.delete(key);
  const hash = new URLSearchParams(url.hash.slice(1));
  if (callbackKeys.some((key) => hash.has(key))) {
    for (const key of callbackKeys) hash.delete(key);
    url.hash = hash.toString();
  }
  return url.pathname + url.search + url.hash;
}
