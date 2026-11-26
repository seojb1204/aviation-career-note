import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  googleSignInOptions,
  startGoogleSignIn,
  cleanAuthCallbackUrl,
  readAuthCallback,
  loginErrorMessage,
} from "../src/auth";

test("Google 로그인: 같은 사이트 루트로만 복귀하며 외부 next 값·인증 토큰을 전달하지 않음", () => {
  const options = googleSignInOptions(
    "https://career.example.com/?next=https://evil.example&code=private#access_token=private",
  );
  assert.equal(options.provider, "google");
  assert.equal(options.options.redirectTo, "https://career.example.com/");
  assert.deepEqual(options.options.queryParams, { prompt: "select_account" });
  assert.throws(() => googleSignInOptions("http://career.example.com/"));
  assert.throws(() =>
    googleSignInOptions("https://user:pass@career.example.com/"),
  );
  assert.equal(
    googleSignInOptions("http://localhost:4173/").options.redirectTo,
    "http://localhost:4173/",
  );
});
test("Google 로그인: SDK 연결 오류를 성공으로 처리하지 않음", async () => {
  let request: unknown;
  const failure = { message: "Unsupported provider" };
  const fake = {
    auth: {
      signInWithOAuth: async (input: unknown) => {
        request = input;
        return { error: failure };
      },
    },
  } as unknown as SupabaseClient;
  await assert.rejects(
    startGoogleSignIn(fake, "https://career.example.com/"),
    (e) => e === failure,
  );
  assert.equal((request as { provider: string }).provider, "google");
});
test("Google 로그인: 취소·만료 오류는 이해 가능한 안내로 표시하고 원문을 노출하지 않음", () => {
  const result = readAuthCallback(
    "https://career.example.com/?error=access_denied&error_description=private_data",
  );
  assert.match(result.error!, /취소/);
  assert.ok(!result.error!.includes("private_data"));
  assert.match(
    loginErrorMessage({ code: "flow_state_expired", message: "private_data" }),
    /만료/,
  );
  assert.ok(
    !loginErrorMessage({ message: "private_data" }).includes("private_data"),
  );
});
test("Google 로그인: 콜백 처리 후 코드·토큰을 주소에서 제거하고 일반 화면 주소를 보존", () => {
  assert.equal(
    cleanAuthCallbackUrl(
      "https://career.example.com/?code=private&tab=career#access_token=private&refresh_token=private",
    ),
    "/?tab=career",
  );
  assert.equal(
    cleanAuthCallbackUrl(
      "https://career.example.com/?error=access_denied&state=private#guide",
    ),
    "/#guide",
  );
  assert.equal(
    readAuthCallback("https://career.example.com/?code=private").hasCode,
    true,
  );
});
