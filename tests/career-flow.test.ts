import test from "node:test";
import assert from "node:assert/strict";
import {
  careerFlow,
  dateTime,
  endDate,
  zoomView,
  boundView,
  fitView,
  DAY,
} from "../src/careerFlow";
import { seed } from "../src/seed";
const base = seed().career.entries[0];
test("웹 고등학교 구간은 18%로 축소하고 최근 기록·날짜 역변환을 보존", () => {
  const entries = seed().career.entries;
  const original = JSON.stringify(entries);
  for (const width of [390, 1440]) {
    const normal = careerFlow(entries, "2026-12-01", width);
    const compact = careerFlow(entries, "2026-12-01", width, true);
    assert.ok(Math.abs(compact.compressionBoundary! - .18) < 1e-12);
    const school = compact.items.find(i => i.entry.subtype === "고등학교")!;
    const old = normal.items.find(i => i.entry.id === school.entry.id)!;
    assert.ok(school.to - school.from < old.to - old.from);
    for (const item of compact.items) {
      assert.ok(Math.abs(compact.timeAt(item.from) - dateTime(item.entry.start)) < 1);
      assert.ok(Math.abs(compact.timeAt(item.to) - dateTime(endDate(item.entry, "2026-12-01"))) < 1);
    }
  }
  assert.equal(JSON.stringify(entries), original);
  const onlySchool = entries.filter(e => e.subtype === "고등학교");
  assert.equal(careerFlow(onlySchool, "2026-12-01", 390, true).compressionBoundary, null);
});
const record = (
  id: string,
  start: string,
  end: string,
  category = base.category,
) => ({ ...base, id, start, end, category, ongoing: false });
test("PC/모바일 전체 기록과 실제 날짜 비율 보존, 학력 아래·경력·활동·점 위", () => {
  const entries = [
    record("edu", "2000-01-01", "2026-12-01", "education"),
    record("job", "2025-01-01", "2025-06-01", "career"),
    record("short", "2025-02-01", "2025-02-02", "activity"),
    record("point", "2025-02-01", "", "certificate"),
  ];
  for (const width of [300, 1100]) {
    const l = careerFlow(entries, "2026-12-01", width);
    assert.equal(l.items.length, 4);
    const [edu, job, short, point] = l.items;
    assert.ok(
      edu.row < job.row && job.row < short.row && short.row < point.row,
    );
    for (const i of l.items) {
      assert.ok(i.from >= 0 && i.to <= 1);
      assert.ok(
        Math.abs(
          i.to -
            i.from -
            (dateTime(endDate(i.entry, "2026-12-01")) -
              dateTime(i.entry.start)) /
              (l.max - l.min),
        ) < 1e-12,
      );
    }
    assert.ok((short.to - short.from) * l.plotWidth < 1);
    assert.ok(short.hitTo - short.hitFrom >= 44);
    assert.equal(point.from, point.to);
  }
});
test("같은 날짜 100건은 별도 행, 터치 영역까지 겹침 없이 전체 유지", () => {
  const entries = Array.from({ length: 100 }, (_, i) =>
    record(String(i), "2026-01-01", "2026-03-01", "activity"),
  );
  const l = careerFlow(entries, "2026-12-01", 300);
  assert.equal(l.items.length, 100);
  assert.equal(new Set(l.items.map((i) => i.row)).size, 100);
  const regular = careerFlow(seed().career.entries, "2026-12-01", 300);
  for (const a of regular.items)
    for (const b of regular.items) {
      if (a === b || a.row !== b.row) continue;
      assert.ok(a.hitTo + 9 <= b.hitFrom || b.hitTo + 9 <= a.hitFrom);
    }
});
test("빈 기록, 단일 시점, 긴 이름, 진행 중 기준일, 잘못된 기간 분리", () => {
  assert.equal(careerFlow([], "2026-12-01").items.length, 0);
  const p = careerFlow(
    [record("one", "2026-05-01", "", "certificate")],
    "2026-12-01",
    280,
  );
  assert.ok(p.max > p.min);
  assert.ok(Number.isFinite(p.items[0].from));
  const e = {
    ...record("ongoing", "2024-03-01", "", "education"),
    ongoing: true,
    title: "아주 긴 이름 ".repeat(40),
  };
  assert.equal(endDate(e, "2026-09-01"), "2026-09-01");
  const l = careerFlow([e, record("bad", "invalid", "")], "2026-09-01");
  assert.equal(l.invalidCount, 1);
  assert.equal(l.items[0].entry.title, e.title);
});
test("핀치 중점 날짜 유지, 이동 중점 따라가기, 최소/최대/좌우 경계 제한", () => {
  const w = 300,
    v = { scale: 2, offset: 0.2 },
    anchor = 120,
    next = 140;
  const before = v.offset + anchor / (w * v.scale),
    after = zoomView(v, 4, anchor, next, w, 64);
  assert.ok(
    Math.abs(before - (after.offset + next / (w * after.scale))) < 1e-12,
  );
  assert.deepEqual(zoomView(v, 0.1, anchor, next, w, 64), fitView);
  assert.deepEqual(boundView(100, 2, 64), { scale: 64, offset: 1 - 1 / 64 });
  assert.equal(boundView(4, -10, 64).offset, 0);
});

test("0일 활동의 폭은 0, 잘못된 달력 날짜를 다른 날짜로 바꾸지 않음", () => {
  const l = careerFlow(
    [
      record("zero", "2026-03-01", "2026-03-01", "activity"),
      record("invalid", "2026-02-31", "2026-03-10", "activity"),
    ],
    "2026-12-01",
    300,
  );
  assert.equal(l.items.length, 1);
  assert.equal(l.invalidCount, 1);
  assert.equal(l.items[0].from, l.items[0].to);
  assert.equal(l.items[0].hitTo - l.items[0].hitFrom, 44);
});

test("web education is a dated background, not a competing event row", () => {
  const demo = seed().career.entries;
  const filtered = demo.filter(entry => entry.category === "education");
  assert.ok(filtered.length > 0);
  const mobile = careerFlow(demo, "2026-12-01", 360, true, true);
  assert.equal(mobile.education.length, filtered.length);
  assert.ok(mobile.education.every(item => item.from <= item.to));
  assert.ok(mobile.items.every(item => item.group !== "education" && item.row >= 0));
  const educationOnly = careerFlow(filtered, "2026-12-01", 360, true, true);
  assert.equal(educationOnly.education.length, filtered.length);
  assert.equal(educationOnly.items.length, 0);
  assert.equal(careerFlow(filtered, "2026-12-01", 360).items.length, filtered.length);
  assert.deepEqual(zoomView({scale: 3, offset: .4}, .4, 90, 160, mobile.plotWidth, mobile.maxScale), {scale: 1, offset: 0});
});
