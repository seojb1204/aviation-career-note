import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
function check(url: string, key: string) {
  return spawnSync(process.execPath, ["scripts/check-config.mjs"], {
    encoding: "utf8",
    env: {
      ...process.env,
      VITE_SUPABASE_URL: url,
      VITE_SUPABASE_PUBLISHABLE_KEY: key,
    },
  });
}
test("배포 설정: 주소와 키가 모두 비어 있을 때만 데모 허용", () => {
  assert.equal(check("", "").status, 0);
  assert.notEqual(check("https://example.supabase.co", "").status, 0);
});
test("배포 설정: 비밀 키를 공개 번들에 넣으려 하면 빌드 거부", () => {
  const r = check("https://example.supabase.co", "sb_secret_fake_test_value");
  assert.notEqual(r.status, 0);
  assert.ok(!r.stderr.includes("sb_secret_fake_test_value"));
});
test("배포 설정: 공개용 키와 HTTPS 주소는 허용", () =>
  assert.equal(
    check("https://example.supabase.co", "sb_publishable_fake_test_value")
      .status,
    0,
  ));
test("배포 설정: HTTP 주소 및 URL 내 인증정보 거부", () => {
  assert.notEqual(
    check("http://example.supabase.co", "sb_publishable_fake_test_value")
      .status,
    0,
  );
  assert.notEqual(
    check(
      "https://fake:fake@example.supabase.co",
      "sb_publishable_fake_test_value",
    ).status,
    0,
  );
});
