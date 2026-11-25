import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/seed";
import { loadState, persist } from "../src/storage";
const values = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  },
  configurable: true,
});
test("데모 저장: 저장 후 다시 불러오면 변경 이력 유지", async () => {
  values.clear();
  const s = seed();
  s.career.profile.name = "가상 검증";
  await persist(s, 0);
  assert.equal(loadState().state.career.profile.name, "가상 검증");
});
test("데모 저장: 오래된 탭의 저장은 최신 내용 덮어쓰기 없이 거부", async () => {
  values.clear();
  const s = seed();
  s.career.profile.name = "최신 저장";
  await persist(s, 0);
  await assert.rejects(() => persist(seed(), 0), /다른 탭/);
  assert.equal(loadState().state.career.profile.name, "최신 저장");
});
test("데모 저장: 손상된 데이터를 자동으로 덮어쓰지 않음", () => {
  values.set("career-note-demo-v1", "{bad");
  const r = loadState();
  assert.match(r.error, /읽을 수 없습니다/);
  assert.equal(values.get("career-note-demo-v1"), "{bad");
});
test("데모 저장: 저장소 한도 오류가 성공으로 처리되지 않음", async () => {
  values.clear();
  const original = localStorage.setItem;
  localStorage.setItem = () => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  };
  try {
    await assert.rejects(() => persist(seed(), 0), /Quota/);
    assert.equal(values.size, 0);
  } finally {
    localStorage.setItem = original;
  }
});
