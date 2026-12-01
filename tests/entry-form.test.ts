import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React from "react";
import { EntryForm } from "../src/Forms";
import type { Entry } from "../src/domain";

test("학력 입력: 종류 전환 뒤 표시된 기본 만점으로 저장하고 선택한 만점의 경계를 지킴", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "https://example.test" });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { render, fireEvent, act, cleanup } = await import("@testing-library/react");
  const entry: Entry = {
    id: "gpa-test", category: "activity", title: "가상학교", organization: "",
    start: "2026-01-01", end: "", ongoing: true,
    subtype: "", value: null, scale: 4.5, description: "",
  };
  try {
    for (const scenario of [
      { scale: null, value: "4.2", valid: true },
      { scale: null, value: "4.5", valid: true },
      { scale: null, value: "4.6", valid: false },
      { scale: "4.3", value: "4.3", valid: true },
      { scale: "4.3", value: "4.4", valid: false },
      { scale: "4", value: "4", valid: true },
      { scale: "4", value: "4.01", valid: false },
      { scale: null, value: "0", valid: true },
      { scale: null, value: "", valid: true },
    ]) {
      dom.window.localStorage.clear(); // independent grade scenario; draft recovery is tested separately
      const saved: Entry[] = [];
      let closed = false;
      const ui = render(React.createElement(EntryForm, {
        entry, entries: [], onSave: async e => { saved.push(e); },
        onClose: () => { closed = true; },
      }));
      fireEvent.change(ui.getByLabelText("활동 종류"), { target: { value: "education" } });
      fireEvent.change(ui.getByLabelText("학력 구분"), { target: { value: "대학교" } });
      assert.equal((ui.getByLabelText("학점 만점") as HTMLSelectElement).value, "4.5");
      if (scenario.scale !== null)
        fireEvent.change(ui.getByLabelText("학점 만점"), { target: { value: scenario.scale } });
      fireEvent.change(ui.getByLabelText("학점", { exact: true }), { target: { value: scenario.value } });
      await act(async () => { fireEvent.submit(ui.getByRole("button", { name: "기록 저장" }).closest("form")!); });
      assert.equal(saved.length, scenario.valid ? 1 : 0, JSON.stringify(scenario));
      assert.equal(closed, scenario.valid);
      if (scenario.valid) {
        assert.equal(saved[0].scale, Number(scenario.scale ?? 4.5));
        assert.equal(saved[0].value, scenario.value === "" ? null : Number(scenario.value));
      } else assert.match(ui.getByRole("alert").textContent || "", /만점/);
      cleanup();
    }
  } finally { cleanup(); dom.window.close(); }
});
