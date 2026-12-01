import test from "node:test";
import assert from "node:assert/strict";
import { createBackend, type Role } from "../src/backend";
import { seed } from "../src/seed";
import type { SupabaseClient } from "@supabase/supabase-js";
function fake(role: Role = "student", newUser = false) {
  let registered = !newUser;
  const calls: { table: string; cursor?: string }[] = [];
  const rpcCalls: { name: string; payload: any }[] = [];
  const pages: any[][] = [];
  let fail = false;
  const s = seed();
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "server-identity" } },
        error: null,
      }),
      signOut: async () => ({ error: null }),
    },
    from: (table: string) => {
      const call: { table: string; cursor?: string } = { table };
      calls.push(call);
      const q: any = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: () => q,
        or: (cursor: string) => {
          call.cursor = cursor;
          return q;
        },
        maybeSingle: async () => ({
          data:
            table === "career_memberships"
              ? registered
                ? {
                    user_id: "server-identity",
                    department_id: "dept",
                    role,
                    active: true,
                  }
                : null
              : table === "career_drafts"
                ? { career: s.career, revision: 1 }
                : { criteria: s.criteria },
          error: null,
        }),
        then: (resolve: any, reject: any) =>
          Promise.resolve({
            data: pages.shift() || [],
            error: fail ? { message: "network failure" } : null,
          }).then(resolve, reject),
      };
      return q;
    },
    rpc: async (name: string, payload: any) => {
      rpcCalls.push({ name, payload });
      if (name === "career_enroll_google_student" && !fail) registered = true;
      return fail
        ? { data: null, error: { message: "network failure" } }
        : { data: { revision: 2 }, error: null };
    },
  } as unknown as SupabaseClient;
  return {
    backend: createBackend(client),
    calls,
    rpcCalls,
    pages,
    setFailure: () => {
      fail = true;
    },
    s,
  };
}
test("서버 연결: 신규 계정만 서버에 학생 등록을 요청하고 이후 본인 소속을 다시 조회", async () => {
  const f = fake("student", true);
  assert.equal((await f.backend.load()).role, "student");
  assert.deepEqual(f.rpcCalls, [
    { name: "career_enroll_google_student", payload: undefined },
  ]);
  assert.equal(
    f.calls.filter((c) => c.table === "career_memberships").length,
    2,
  );
  await f.backend.load();
  assert.equal(f.rpcCalls.length, 1);
});
test("서버 연결: 초기 로딩은 학생 작성본 직접 조회 대신 별도 최신 기록 API를 사용", async () => {
  const f = fake("teacher");
  const w = await f.backend.load();
  assert.equal(w.role, "teacher");
  assert.equal(w.state.career.entries.length, 0);
  assert.ok(!f.calls.some((c) => c.table === "career_drafts"));
  await f.backend.listCurrentStudents("cursor");
  assert.deepEqual(f.rpcCalls[0], {
    name: "career_list_current_students",
    payload: { p_after: "cursor" },
  });
  f.setFailure();
  await assert.rejects(() => f.backend.listCurrentStudents(), /서버 요청/);
});
test("서버 연결: 관리자는 초안을 요청하지 않고 교수자 기준 저장 경로 사용", async () => {
  const f = fake("admin");
  assert.equal((await f.backend.load()).role, "admin");
  assert.ok(!f.calls.some((c) => c.table === "career_drafts"));
  await f.backend.save(f.s, f.s, "admin");
  assert.equal(f.rpcCalls[0].name, "career_publish_criteria");
});
test("서버 연결: 계정 목록 커서와 변경 예상 버전 전달, 서버 거부 전파", async () => {
  const f = fake("admin");
  await f.backend.listMembers("cursor");
  assert.deepEqual(f.rpcCalls[0], {
    name: "career_list_members",
    payload: { p_after: "cursor" },
  });
  await f.backend.updateMember(
    {
      user_id: "target",
      email: "virtual@example.test",
      role: "student",
      active: true,
      version: 3,
    },
    "teacher",
    false,
  );
  assert.deepEqual(f.rpcCalls[1].payload, {
    p_user_id: "target",
    p_role: "teacher",
    p_active: false,
    p_expected_version: 3,
  });
  f.setFailure();
  await assert.rejects(() => f.backend.listMembers(), /서버 요청/);
});
test("서버 연결: 학생 저장은 본인 작성본과 예상 버전만 전송", async () => {
  const f = fake();
  const next = structuredClone(f.s);
  next.career.profile.name = "변경";
  next.submissions = [{ id: "위조" } as any];
  const saved = await f.backend.save(f.s, next, "student");
  assert.equal(f.rpcCalls[0].name, "career_save_draft");
  assert.deepEqual(Object.keys(f.rpcCalls[0].payload).sort(), [
    "p_career",
    "p_expected_revision",
  ]);
  assert.equal(saved.submissions.length, 0);
  assert.equal(saved.revision, 2);
});
test("서버 연결: 제출 요청에 클라이언트 이력·학생 ID·기준 본문을 넣지 않음", async () => {
  const f = fake();
  await f.backend.submit(f.s, "2026-2", true, "request");
  const p = f.rpcCalls[0].payload;
  assert.equal(f.rpcCalls[0].name, "career_submit_snapshot");
  assert.deepEqual(Object.keys(p).sort(), [
    "p_consent",
    "p_expected_criteria",
    "p_expected_revision",
    "p_request_id",
    "p_semester",
  ]);
  assert.equal(p.p_consent, true);
});
test("서버 연결: 네트워크 실패를 저장 성공으로 처리하거나 로컬 저장으로 우회하지 않음", async () => {
  const f = fake();
  f.setFailure();
  await assert.rejects(
    () => f.backend.save(f.s, f.s, "student"),
    /서버 요청을 완료하지 못했습니다/,
  );
  await assert.rejects(
    () => f.backend.submit(f.s, "2026-2", true, "request"),
    /서버 요청을 완료하지 못했습니다/,
  );
});
test("서버 연결: 500건을 넘는 제출본도 다음 페이지를 읽고 안정된 커서 사용", async () => {
  const f = fake("teacher");
  const row = (i: number) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    owner_id: "stable-owner",
    request_id: "req",
    semester: "2026-2",
    career: f.s.career,
    criteria: f.s.criteria,
    consent_at: "2026-11-25T01:00:00Z",
    submitted_at: "2026-11-25T01:00:00Z",
  });
  f.pages.push(
    Array.from({ length: 500 }, (_, i) => row(1000 - i)),
    [row(500)],
  );
  const w = await f.backend.load();
  assert.equal(w.state.submissions.length, 501);
  assert.equal(new Set(w.state.submissions.map((s) => s.id)).size, 501);
  const calls = f.calls.filter((c) => c.table === "career_submissions");
  assert.equal(calls.length, 2);
  assert.ok(calls[1].cursor?.includes("000000000501"));
  assert.ok(w.state.submissions.every((s) => s.ownerId === "stable-owner"));
});
