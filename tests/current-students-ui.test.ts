import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React from "react";
import CurrentStudents from "../src/CurrentStudents";
import { seed } from "../src/seed";
import type { CurrentStudent } from "../src/backend";
test("교수자 최신 기록: 전체 페이지 조회, 상세 재조회·수정 갱신, 실패 시 오래된 자료 숨김·재시도", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", {
    url: "https://example.test",
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    ResizeObserver: class { observe(){} disconnect(){} },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { render, fireEvent, act, cleanup } = await import(
    "@testing-library/react"
  );
  const s = seed();
  let fail = false;
  const rows: CurrentStudent[] = Array.from({ length: 51 }, (_, i) => ({
    owner_id: String(i).padStart(3, "0"),
    career: {
      ...structuredClone(s.career),
      profile: { ...s.career.profile, name: `학생${i}`, studentId: `S${i}` },
    },
    revision: 1,
    updated_at: "2026-11-30T00:00:00Z",
  }));
  const calls: (string | undefined)[] = [];
  const backend = {
    listCurrentStudents: async (after?: string) => {
      calls.push(after);
      if (fail) throw Error("권한이 없습니다");
      return structuredClone(
        rows.filter((s) => !after || s.owner_id > after).slice(0, 50),
      );
    },
  };
  const ui = render(
    React.createElement(CurrentStudents, {
      backend,
      demo: [],
      criteria: s.criteria,
    }),
  );
  try {
    await act(async () => {});
    assert.ok(ui.getAllByText("학생50").length);
    assert.deepEqual(calls, [undefined, "049"]);
    assert.equal(ui.queryByText(/학과 통계 보기/), null);
    assert.equal(ui.queryByText(/역량 필터/), null);
    fireEvent.change(ui.getByPlaceholderText("이름 또는 학번"), {target: {value: "S50"}});
    assert.ok(ui.getByRole("button", {name: "학생50 기록 보기"}));
    assert.equal(ui.queryByRole("button", {name: "학생0 기록 보기"}), null);
    fireEvent.change(ui.getByPlaceholderText("이름 또는 학번"), {target: {value: ""}});
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "학생0 기록 보기" })),
    );
    assert.ok(ui.getByText("학생0의 최신 기록"));
    assert.ok(ui.getByRole('heading',{name:'커리어 흐름'}));
    assert.ok(ui.getByRole('heading',{name:'취업 준비 현황'}));
    assert.equal(ui.queryByRole('button',{name:'합격자 평균'}),null);
    assert.ok(ui.getByText('달성률'));
    assert.equal(ui.queryByRole('button',{name:'이 기록 수정'}),null);
    rows[0].career.entries[0].title = "수정 후 새 제목";
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "최신 기록 새로고침" })),
    );
    assert.ok(ui.getAllByText("수정 후 새 제목").length);
    fail = true;
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "최신 기록 새로고침" })),
    );
    assert.match(ui.getByRole("alert").textContent || "", /권한/);
    assert.equal(ui.queryAllByText("수정 후 새 제목").length, 0);
    assert.equal(ui.queryByRole("heading",{name:"커리어 흐름"}),null);
    fail = false;
    rows.splice(0, 1);
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "최신 기록 새로고침" })),
    );
    assert.equal(ui.queryByText("학생0의 최신 기록"), null);
    assert.ok(ui.getAllByText("학생50").length);
  } finally {
    cleanup();
    dom.window.close();
  }
});
