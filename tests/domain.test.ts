import test from "node:test";
import assert from "node:assert/strict";
import {
  actual,
  achievement,
  defaultMetrics,
  submit,
  timelineLayout,
  validateEntry,
  type Entry,
} from "../src/domain";
import { seed } from "../src/seed";
const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: "test",
  category: "activity",
  title: "테스트",
  organization: "가상 기관",
  start: "2026-01-01",
  end: "2026-02-01",
  ongoing: false,
  value: null,
  scale: null,
  subtype: "",
  description: "",
  ...overrides,
});
test("요구: 100%를 초과하는 실제 달성률을 보존", () =>
  assert.equal(achievement(4.2, 4).percent, 105));
test("승인된 정책: 미입력은 0, 비교 기준 없음과 기준 0은 계산 불가", () => {
  assert.equal(achievement(null, 10).percent, 0);
  assert.equal(achievement(0, 10).percent, 0);
  assert.equal(achievement(10, null).status, "기준 미등록");
  assert.equal(achievement(10, 0).status, "기준 0 · 계산 불가");
});
test("승인된 정책: 이력 미입력과 경험 없음 모두 0", () => {
  const c = seed().career;
  c.entries = [];
  assert.equal(actual(c, defaultMetrics[2]), 0);
  c.confirmed = ["certificate"];
  assert.equal(actual(c, defaultMetrics[2]), 0);
});
test("요구: 잘못된 기간 및 실제 존재하지 않는 날짜 거부", () => {
  assert.match(validateEntry(entry({ end: "2025-01-01" }), [])!, /종료일/);
  assert.match(validateEntry(entry({ start: "2026-02-30" }), [])!, /올바른/);
});
test("요구: 음수 및 학점·TOEIC 범위 거부, 0 허용", () => {
  assert.match(validateEntry(entry({ value: -1 }), [])!, /0 이상/);
  assert.match(
    validateEntry(
      entry({ category: "education", value: 4.6, scale: 4.5 }),
      [],
    )!,
    /만점/,
  );
  assert.match(
    validateEntry(
      entry({ category: "language", subtype: "TOEIC", value: 1000 }),
      [],
    )!,
    /990/,
  );
  assert.equal(validateEntry(entry({ value: 0 }), []), null);
});
test("요구: 동일 활동 중복은 거부하되 기간 중복 활동은 허용", () => {
  const e = entry();
  assert.match(validateEntry({ ...e, id: "other" }, [e])!, /이미 등록/);
  assert.equal(
    validateEntry({ ...e, id: "other", title: "다른 활동" }, [e]),
    null,
  );
});
test("요구: 특정 날짜 활동에 종료일 강제하지 않음", () =>
  assert.equal(
    validateEntry(entry({ category: "certificate", end: "" }), []),
    null,
  ));
test("요구: 미동의 제출 거부", () =>
  assert.throws(() => submit(seed(), "2026-2", false, "a"), /동의/));
test("요구: 제출 후 작성본 수정·기준 변경에도 과거 제출본 보존", () => {
  const s = submit(seed(), "2026-2", true, "a");
  s.career.entries[0].title = "변경";
  s.criteria.metrics[0].target = 1;
  assert.equal(s.submissions[0].career.entries[0].title, "한빛고등학교");
  assert.equal(s.submissions[0].criteria.metrics[0].target, 4);
});
test("요구: 동일 제출 요청은 한 번만 생성, 재제출은 새 기록", () => {
  let s = submit(seed(), "2026-2", true, "a");
  s = submit(s, "2026-2", true, "a");
  assert.equal(s.submissions.length, 1);
  s = submit(s, "2026-2", true, "b");
  assert.equal(s.submissions.length, 2);
  assert.notEqual(s.submissions[0].id, s.submissions[1].id);
});
test("요구: 과거 진행 중 경험의 계산 기준일도 보존", () => {
  const s = seed();
  s.career.entries = [entry({ category: "overseas", ongoing: true })];
  const snap = submit(s, "2026-1", true, "a", "2026-02-01T00:00:00Z")
    .submissions[0];
  assert.equal(snap.career.asOf, "2026-02-01");
  assert.equal(actual(snap.career, defaultMetrics[4]), 1.1);
});
test("요구: 학력이 최하단, 추가 수상·교육 이력 누락 없음", () => {
  const l = timelineLayout(seed().career.entries);
  assert.equal(l.rows.at(-1)?.cat, "education");
  assert.equal(
    l.rows.flatMap((r) => r.entries).length,
    seed().career.entries.length,
  );
});
test("요구: 기간 비율 정확성, 100개 중복 활동 모두 유지", () => {
  const entries = Array.from({ length: 100 }, (_, i) =>
    entry({ id: String(i) }),
  );
  const l = timelineLayout(entries, "2026-11-25");
  assert.equal(l.rows.find((r) => r.cat === "activity")!.entries.length, 100);
  assert.ok(
    Math.abs(
      (l.pos("2026-03-04") - l.pos("2026-01-01")) /
        (l.pos("2026-02-01") - l.pos("2026-01-01")) -
        2,
    ) < 0.00001,
  );
});
test("해외 중복 체류일은 이중 집계하지 않음", () => {
  const c = seed().career;
  c.entries = [
    entry({
      id: "a",
      category: "overseas",
      start: "2026-01-01",
      end: "2026-01-31",
    }),
    entry({
      id: "b",
      category: "overseas",
      start: "2026-01-15",
      end: "2026-01-31",
    }),
  ];
  assert.equal(actual(c, defaultMetrics[4]), 1);
});
test("서로 다른 어학시험 수치를 혼합하지 않음", () => {
  const c = seed().career;
  c.entries.push(entry({ category: "language", subtype: "TOEFL", value: 120 }));
  assert.equal(actual(c, defaultMetrics[1]), 890);
});
