import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React from "react";
import AdminMembers from "../src/AdminMembers";
import type { Member } from "../src/backend";
test("관리 화면: 보호 계정 편집 불가, 검토 후 적용, 저장 오류·재시도 및 상태 갱신", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", {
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
  const rows: Member[] = [
    {
      user_id: "admin",
      email: "admin@example.test",
      role: "admin",
      active: true,
      version: 0,
    },
    {
      user_id: "student",
      email: "student@example.test",
      role: "student",
      active: true,
      version: 0,
    },
  ];
  let fail = true,
    calls = 0;
  const backend = {
    listMembers: async () => structuredClone(rows),
    updateMember: async (
      m: Member,
      role: "student" | "teacher",
      active: boolean,
    ) => {
      calls++;
      if (fail) throw Error("연결 실패");
      Object.assign(rows[1], { role, active, version: m.version + 1 });
    },
  };
  const ui = render(React.createElement(AdminMembers, { backend }));
  try {
    await act(async () => {});
    assert.equal(ui.queryByLabelText("admin@example.test 역할"), null);
    fireEvent.change(ui.getByLabelText("student@example.test 역할"), {
      target: { value: "teacher" },
    });
    fireEvent.click(ui.getByRole("button", { name: "변경 검토" }));
    assert.equal(calls, 0);
    assert.ok(ui.getByRole("dialog", { name: "계정 변경 확인" }));
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "변경 적용" })),
    );
    assert.match(ui.getByRole("alert").textContent || "", /연결 실패/);
    assert.equal(rows[1].role, "student");
    fail = false;
    await act(async () =>
      fireEvent.click(ui.getByRole("button", { name: "변경 적용" })),
    );
    assert.equal(rows[1].role, "teacher");
    assert.equal(ui.queryByRole("dialog"), null);
    assert.equal(
      (ui.getByLabelText("student@example.test 역할") as HTMLSelectElement)
        .value,
      "teacher",
    );
    fireEvent.change(ui.getByLabelText("불러온 계정에서 이메일 검색"), {
      target: { value: "nonexistent" },
    });
    assert.equal(ui.queryByLabelText("student@example.test 역할"), null);
  } finally {
    cleanup();
    dom.window.close();
  }
});
