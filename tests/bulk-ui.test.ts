import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React from "react";
import BulkEntry from "../src/BulkEntry";

test("일괄 입력 화면: 붙여넣기 → 검토 → 저장 실패 시 유지 → 재시도·연속 클릭 방지 → 성공 후 초기화", async () => {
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
  let calls = 0,
    closed = 0;
  let release: () => void = () => {};
  const save = async () => {
    calls++;
    if (calls === 1) throw Error("테스트 연결 실패");
    await new Promise<void>((resolve) => {
      release = resolve;
    });
  };
  const props = {
    open: true,
    existing: [],
    onClose: () => {
      closed++;
    },
    onSave: save,
  };
  const ui = render(React.createElement(BulkEntry, props));
  try {
    fireEvent.click(ui.getByRole("button", { name: "표 붙여넣기" }));
    fireEvent.change(ui.getByLabelText("표 내용 (탭으로 구분된 여러 행)"), {
      target: {
        value:
          "자격증\t가상 안전인증\t기관\t2026-01-01\n봉사활동\t가상 봉사\t기관\t2026-01-02\t2026-01-02\t4",
      },
    });
    fireEvent.click(ui.getByRole("button", { name: "입력 목록에 추가" }));
    assert.equal(ui.getAllByLabelText("활동명").length, 2);
    fireEvent.click(ui.getByRole("button", { name: "표 붙여넣기" }));
    fireEvent.change(ui.getByLabelText("표 내용 (탭으로 구분된 여러 행)"), {
      target: { value: "아직 목록에 넣지 않은 내용" },
    });
    fireEvent.click(ui.getByRole("button", { name: "입력 확인하기" }));
    assert.match(ui.getByRole("alert").textContent || "", /먼저 입력 목록/);
    assert.equal(calls, 0);
    fireEvent.change(ui.getByLabelText("표 내용 (탭으로 구분된 여러 행)"), {
      target: { value: "" },
    });
    fireEvent.click(ui.getByRole("button", { name: "입력 확인하기" }));
    assert.equal(ui.getAllByRole("listitem").length, 2);
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "2건 한 번에 저장" })),
    );
    assert.match(ui.getByRole("alert").textContent || "", /테스트 연결 실패/);
    assert.equal(closed, 0);
    await act(async () => {
      const button = ui.getByRole("button", { name: "2건 한 번에 저장" });
      fireEvent.click(button);
      fireEvent.click(button);
    });
    assert.equal(calls, 2);
    assert.equal(
      (ui.getByRole("button", { name: "저장 중…" }) as HTMLButtonElement)
        .disabled,
      true,
    );
    fireEvent.click(ui.getByRole("button", { name: "닫기" }));
    assert.equal(closed, 0);
    await act(async () => release());
    assert.equal(closed, 1);
    ui.rerender(React.createElement(BulkEntry, { ...props, open: false }));
    ui.rerender(React.createElement(BulkEntry, props));
    assert.equal(ui.getAllByLabelText("활동명").length, 1);
    assert.equal((ui.getByLabelText("활동명") as HTMLInputElement).value, "");
    fireEvent.change(ui.getByLabelText("활동명"), {
      target: { value: "보관할 입력" },
    });
    ui.rerender(React.createElement(BulkEntry, { ...props, open: false }));
    ui.rerender(React.createElement(BulkEntry, props));
    assert.equal(
      (ui.getByLabelText("활동명") as HTMLInputElement).value,
      "보관할 입력",
    );
    fireEvent.click(ui.getByRole("button", { name: "입력 확인하기" }));
    assert.ok(ui.getByRole("alert"));
    assert.equal(calls, 2);
  } finally {
    cleanup();
    dom.window.close();
  }
});
