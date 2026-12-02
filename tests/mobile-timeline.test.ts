import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/seed";
import {
  mobileTimeline,
  mobileBounds,
  mobileZoom,
  mobileLanes,
  monthTime,
  monthCoordinate,
} from "../src/mobileTimelineModel";
test("모바일 전체 기간은 실제 기록, 고교는 이전 학력, 모든 분야 보존", () => {
  const s = seed(),
    before = JSON.stringify(s);
  const model = mobileTimeline(s.career.entries, "2026-12-02");
  assert.equal(
    model.records.length + model.previous.length,
    s.career.entries.length,
  );
  assert.ok(model.previous.every((e) => e.subtype === "고등학교"));
  assert.ok(model.records.some((r) => r.group === "education"));
  assert.equal(model.initial.span, 12);
  assert.equal(JSON.stringify(s), before);
  for (const r of model.records) {
    assert.ok(r.from >= model.min && r.to <= model.max);
  }
});
test("미니맵 연속 위치·경계와 핀치 중점 보존, 짧은 전체 기록·빈 기록", () => {
  const min = 2024 * 12,
    max = 2028 * 12,
    view = { position: min + 12.45, span: 12 };
  assert.equal(mobileBounds(view, min, max).position, view.position);
  const zoom = mobileZoom(view, 2, 0.4, 0.4, min, max);
  assert.equal(zoom.span, 6);
  assert.ok(
    Math.abs(
      zoom.position + 0.4 * zoom.span - (view.position + 0.4 * view.span),
    ) < 1e-8,
  );
  assert.equal(
    mobileBounds({ position: min - 5, span: 12 }, min, max).position,
    min,
  );
  assert.equal(
    mobileBounds({ position: max, span: 12 }, min, max).position,
    max - 12,
  );
  assert.equal(mobileBounds({ position: min, span: 12 }, min, min + 1).span, 1);
  assert.equal(mobileTimeline([], "2026-12-02").records.length, 0);
  assert.ok(
    Math.abs(monthCoordinate(monthTime(min + 3.48)) - (min + 3.48)) < 1e-7,
  );
});
test("동시 활동과 좁은 터치 영역은 별도 레인, 단일 시점·긴 이름·잘못된 날짜", () => {
  const e = seed().career.entries[0];
  const entries = Array.from({ length: 12 }, (_, i) => ({
    ...e,
    id: String(i),
    category: "activity" as const,
    start: "2025-05-01",
    end: "2025-05-02",
    title: "긴 이름".repeat(30),
  }));
  const model = mobileTimeline(entries, "2025-05-02");
  const lanes = mobileLanes(
    model.records,
    { position: model.min, span: 12 },
    220,
  );
  assert.equal(new Set(lanes.map((r) => r.lane)).size, 12);
  const bad = mobileTimeline([{ ...e, start: "2025-02-31" }], "2026-12-02");
  assert.equal(bad.invalidCount, 1);
});
test("4년 미니맵은 기록 없는 중간 기간과 양끝까지 연속 탐색", () => {
  const e = seed().career.entries[0];
  const model = mobileTimeline(
    [
      { ...e, id: "a", category: "certificate", start: "2024-01-03", end: "" },
      { ...e, id: "b", category: "award", start: "2027-12-20", end: "" },
    ],
    "2027-12-31",
  );
  assert.equal(model.max - model.min, 48);
  const view = mobileBounds(
    { position: model.min + 15.37, span: 12 },
    model.min,
    model.max,
  );
  assert.equal(view.position, model.min + 15.37);
  assert.equal(
    model.records.filter(
      (r) => r.from < view.position + view.span && r.to > view.position,
    ).length,
    0,
  );
});
