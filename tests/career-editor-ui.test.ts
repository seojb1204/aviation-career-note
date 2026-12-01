import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import CareerEditor from "../src/CareerEditor";
import { seed } from "../src/seed";
import type { Career } from "../src/domain";

test("통합 화면: 프로필·분류별 입력 → 1회 전체 저장 / 실패 보존·연속 클릭 차단·기존 기록 유지", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://example.test",
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { render, fireEvent, act, cleanup } = await import(
    "@testing-library/react"
  );
  const base = seed().career;
  let calls = 0,
    closed = 0;
  let saved: Career | undefined;
  let release = () => {};
  const ui = render(
    React.createElement(CareerEditor, {
      career: base,
      onClose: () => closed++,
      onSave: async (c: Career) => {
        calls++;
        if (calls === 1) throw Error("연결 실패");
        saved = c;
        await new Promise<void>((resolve) => (release = resolve));
      },
    }),
  );
  try {
    fireEvent.change(ui.getByLabelText("이름"), {
      target: { value: "통합 검증" },
    });
    fireEvent.click(ui.getByRole("button", { name: "학력 추가" }));
    fireEvent.change(ui.getByLabelText("학력 3 학교명"), {
      target: { value: "추가학교" },
    });
    fireEvent.change(ui.getByLabelText("학력 3 시작일"), {
      target: { value: "2024-03-01" },
    });
    fireEvent.click(ui.getByLabelText("학력 3 진행 중"));
    fireEvent.change(ui.getByLabelText("학력 3 학력 구분"), {
      target: { value: "대학교" },
    });
    fireEvent.change(ui.getByLabelText("학력 3 학점"), {
      target: { value: "4.6" },
    });
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "전체 저장" })),
    );
    assert.equal(calls, 0);
    assert.match(ui.container.textContent || "", /만점 이하/);
    fireEvent.change(ui.getByLabelText("학력 3 학점"), {
      target: { value: "4.2" },
    });
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "전체 저장" })),
    );
    assert.equal(calls, 1);
    assert.equal(closed, 0);
    assert.equal(
      (ui.getByLabelText("이름") as HTMLInputElement).value,
      "통합 검증",
    );
    assert.match(ui.container.textContent || "", /연결 실패/);
    await act(async () => {
      const b = ui.getByRole("button", { name: "전체 저장" });
      fireEvent.click(b);
      fireEvent.click(b);
    });
    assert.equal(calls, 2);
    assert.equal(saved!.profile.name, "통합 검증");
    assert.deepEqual(
      base.entries.map(e=>saved!.entries.find(x=>x.id===e.id)),
      base.entries,
    );
    assert.equal(saved!.entries.find(e=>e.title === "추가학교")!.value, 4.2);
    assert.equal(saved!.entries.find(e=>e.title === "추가학교")!.scale, 4.5);
    await act(async () => release());
    assert.equal(closed, 1);
  } finally {
    cleanup();
    dom.window.close();
  }
});
test("통합 화면: 문서 가져오기 제거, 표 오류·미저장 입력 보존과 전체 저장", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://example.test",
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { render, fireEvent, act, cleanup } = await import(
    "@testing-library/react"
  );
  const base = { ...seed().career, entries: [] };
  let closed = 0,
    saved: Career | undefined;
  const ui = render(
    React.createElement(CareerEditor, {
      career: base,
      onClose: () => closed++,
      onSave: async (c: Career) => {
        saved = c;
      },
    }),
  );
  try {
    assert.equal(ui.queryByLabelText("추출 텍스트"), null);
    assert.equal(ui.queryByLabelText("PDF·Word 파일"), null);
    assert.doesNotMatch(
      ui.container.textContent || "",
      /기존 \d+건|입력 중 \d+행/,
    );
    fireEvent.change(ui.getByLabelText("표 내용 (탭으로 구분된 여러 행)"), {
      target: { value: "알수없는분류\t기록\t기관\t2026-01-01" },
    });
    fireEvent.click(ui.getByRole("button", { name: "표를 입력 목록에 추가" }));
    assert.match(ui.container.textContent || "", /1행의 종류/);
    assert.match(
      (
        ui.getByLabelText(
          "표 내용 (탭으로 구분된 여러 행)",
        ) as HTMLTextAreaElement
      ).value,
      /알수없는분류/,
    );
    fireEvent.change(ui.getByLabelText("표 내용 (탭으로 구분된 여러 행)"), {
      target: { value: "공인외국어\tTOEIC\tETS\t2026-02-01\t\t800\tTOEIC" },
    });
    fireEvent.click(ui.getByRole("button", { name: "표를 입력 목록에 추가" }));
    fireEvent.click(ui.getAllByRole("button", { name: "닫기" })[0]);
    assert.equal(closed, 0);
    assert.ok(ui.getByRole("button", { name: "계속 입력" }));
    fireEvent.click(ui.getByRole("button", { name: "계속 입력" }));
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "전체 저장" })),
    );
    assert.equal(saved!.entries.length, 1);
    assert.equal(saved!.entries[0].value, 800);
    assert.equal(closed, 1);
  } finally {
    cleanup();
    dom.window.close();
  }
});
