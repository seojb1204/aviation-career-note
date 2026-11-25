import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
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

test("배포 설정: 사용자 지정 모드의 비밀 키도 실제 Vite 빌드 전에 차단", () => {
  const fixture = mkdtempSync(resolve(".config-check-"));
  try {
    mkdirSync(join(fixture, "scripts"));
    copyFileSync("vite.config.mjs", join(fixture, "vite.config.mjs"));
    copyFileSync(
      "scripts/check-config.mjs",
      join(fixture, "scripts/check-config.mjs"),
    );
    writeFileSync(
      join(fixture, "index.html"),
      "<html><body>Configuration validation fixture</body></html>",
    );
    const env = { ...process.env };
    delete env.VITE_SUPABASE_URL;
    delete env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const build = () =>
      spawnSync(
        process.execPath,
        [
          resolve("node_modules/vite/bin/vite.js"),
          "build",
          "--mode",
          "validation",
        ],
        { cwd: fixture, env, encoding: "utf8" },
      );
    const setKey = (key: string) =>
      writeFileSync(
        join(fixture, ".env.validation"),
        `VITE_SUPABASE_URL=https://example.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=${key}\n`,
      );
    setKey("sb_secret_fake_mode_test");
    const rejected = build();
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /Only modern Supabase publishable keys/);
    assert.ok(
      !(rejected.stdout + rejected.stderr).includes("sb_secret_fake_mode_test"),
    );
    setKey("sb_publishable_fake_mode_test");
    const accepted = build();
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.match(
      accepted.stdout,
      /Client configuration validated; server mode/,
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
