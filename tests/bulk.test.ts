import test from "node:test";
import assert from "node:assert/strict";
import {
  appendBulk,
  blankBulkRow,
  parseClipboard,
  pasteColumns,
  reviewBulk,
} from "../src/bulk";
import { seed } from "../src/seed";
const text =
  "공인외국어\tTOEIC\tETS\t2026-03-15\t\t850\tTOEIC\n봉사활동\t환경정화\t가상 기관\t2026-05-10\t2026-05-10\t12";
test("일괄 입력: 헤더, CRLF, 빈 마지막 행 및 서로 다른 종류의 실제 수치 보존", () => {
  const rows = parseClipboard(
    "\uFEFF" +
      pasteColumns.join("\t") +
      "\r\n" +
      text.replaceAll("\n", "\r\n") +
      "\r\n",
  );
  const result = reviewBulk(rows, []);
  assert.equal(result.valid, true);
  assert.deepEqual(
    result.entries.map((e) => [e.category, e.value]),
    [
      ["language", 850],
      ["volunteer", 12],
    ],
  );
  assert.equal(result.entries[0].end, "");
});
test("일괄 입력: 따옴표 안의 줄바꿈·탭·따옴표를 보존", () => {
  const rows = parseClipboard(
    '자격증\t"항공\t안전"\t기관\t2026-01-01\t\t\t\t\t"첫 줄\n둘째 ""줄"""',
  );
  assert.equal(rows[0].title, "항공\t안전");
  assert.equal(rows[0].description, '첫 줄\n둘째 "줄"');
});
test("일괄 입력: 잘못된 열·헤더·따옴표·크기와 101건 거부, 100건 허용", () => {
  for (const s of [
    "",
    "자격증\t하나",
    "종류\t활동명\t시작일\t기관",
    '자격증\t"닫히지 않음',
    "x".repeat(300001),
  ])
    assert.throws(() => parseClipboard(s));
  const line = "자격증\t인증\t기관\t2026-01-01";
  assert.equal(parseClipboard(Array(100).fill(line).join("\n")).length, 100);
  assert.throws(
    () => parseClipboard(Array(101).fill(line).join("\n")),
    /100건/,
  );
});
test("일괄 입력: 낯선 종류·유효하지 않은 날짜·필수 세부종류·수치 범위 표시", () => {
  for (const patch of [
    { category: "__proto__" },
    { start: "2026-02-30" },
    { value: "문자" },
    { value: "-1" },
    { value: "991" },
    { subtype: "" },
  ]) {
    const rows = parseClipboard(text).slice(0, 1);
    Object.assign(rows[0], patch);
    assert.equal(reviewBulk(rows, []).valid, false, JSON.stringify(patch));
  }
  const rows = parseClipboard(
    "학력\t가상 대학교\t학과\t2025-03-01\t진행 중\t4.6\t대학교\t4.5",
  );
  assert.equal(reviewBulk(rows, []).valid, false);
  rows[0].value = "0";
  assert.equal(reviewBulk(rows, []).valid, true);
  rows[0].scale = "100";
  assert.equal(reviewBulk(rows, []).valid, false);
});
test("일괄 입력: 목록 내부와 기존 기록의 중복 모두 거부", () => {
  const rows = parseClipboard(text);
  assert.equal(
    reviewBulk([...rows, { ...rows[0], id: crypto.randomUUID() }], []).valid,
    false,
  );
  assert.equal(reviewBulk(rows, reviewBulk(rows, []).entries).valid, false);
});
test("일괄 입력: 빈 행 무시, 0과 빈 수치 구별, 진행 중 기간 정규화", () => {
  const rows = parseClipboard("봉사활동\t봉사\t기관\t2026-01-01\t진행 중\t0");
  const r = reviewBulk([blankBulkRow(), ...rows], []);
  assert.equal(r.valid, true);
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].value, 0);
  assert.equal(r.entries[0].end, "");
  rows[0].value = "";
  assert.equal(reviewBulk(rows, []).entries[0].value, null);
});
test("일괄 입력: 원본과 제출본은 변경하지 않고 전체 검증 성공 후에만 추가", () => {
  const state = seed();
  const before = structuredClone(state);
  const rows = parseClipboard(text);
  const next = appendBulk(state, rows);
  assert.deepEqual(state, before);
  assert.equal(next.career.entries.length, state.career.entries.length + 2);
  assert.equal(next.submissions, state.submissions);
  assert.equal(next.criteria, state.criteria);
  assert.throws(() => appendBulk(next, rows));
  rows[1].end = "2020-01-01";
  assert.throws(() => appendBulk(state, rows));
  assert.deepEqual(state, before);
});
test("일괄 입력: 전체 1,000건 초과 및 문자열 길이 제한", () => {
  const rows = parseClipboard(text);
  assert.match(
    reviewBulk(
      rows,
      Array(1000).fill({
        ...reviewBulk(rows, []).entries[0],
        title: "다른 기록",
      }),
    ).globalError,
    /1,000/,
  );
  rows[0].title = "a".repeat(101);
  assert.equal(reviewBulk(rows, []).valid, false);
});
