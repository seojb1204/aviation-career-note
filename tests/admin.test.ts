import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { seed } from "../src/seed";
const db = new PGlite();
const dept = "10000000-0000-4000-8000-000000000001",
  otherDept = "10000000-0000-4000-8000-000000000002";
const admin = "20000000-0000-4000-8000-000000000001",
  student = "20000000-0000-4000-8000-000000000002",
  teacher = "20000000-0000-4000-8000-000000000003",
  outsider = "20000000-0000-4000-8000-000000000004",
  inactive = "20000000-0000-4000-8000-000000000005",
  admin2 = "20000000-0000-4000-8000-000000000006";
async function asUser(
  id: string | null,
  sql: string,
  params: any[] = [],
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      id || "",
    ]);
    return tx.query<Record<string, any>>(sql, params);
  });
}
const change = (
  actor: string | null,
  target = student,
  role = "teacher",
  active = true,
  version = 0,
) =>
  asUser(actor, "select public.career_update_member($1,$2,$3,$4)", [
    target,
    role,
    active,
    version,
  ]);
before(async () => {
  await db.exec(
    "create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;",
  );
  await db.exec(await readFile("db/schema.sql", "utf8"));
  await db.exec(await readFile("db/admin-roles.sql", "utf8"));
  await db.query(
    "insert into public.career_departments(id,name) values($1,$2),($3,$4)",
    [dept, "가상 학과", otherDept, "다른 학과"],
  );
  for (const [id, role, d, active] of [
    [admin, "admin", dept, true],
    [student, "student", dept, true],
    [teacher, "teacher", dept, true],
    [outsider, "student", otherDept, true],
    [inactive, "admin", dept, false],
    [admin2, "admin", dept, true],
  ]) {
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      id,
      `${id}@example.test`,
    ]);
    await db.query(
      "insert into public.career_memberships(user_id,department_id,role,active) values($1,$2,$3,$4)",
      [id, d, role, active],
    );
  }
  await asUser(student, "select public.career_save_draft($1,0)", [
    JSON.stringify(seed().career),
  ]);
});
after(() => db.close());
test("관리자: 익명·학생·교수자·중지 관리자에게 목록/변경 거부", async () => {
  for (const id of [null, student, teacher, inactive]) {
    await assert.rejects(
      () => asUser(id, "select * from public.career_list_members(null)"),
      /not_authorized/,
    );
    await assert.rejects(() => change(id), /not_authorized/);
  }
  await assert.rejects(
    () =>
      asUser(
        null,
        "select * from public.career_list_members(null)",
        [],
        "anon",
      ),
    /permission denied/,
  );
  await db.query("update auth.users set raw_user_meta_data=$1 where id=$2", [
    JSON.stringify({ role: "admin" }),
    student,
  ]);
  await assert.rejects(() => change(student), /not_authorized/);
});
test("관리자: 같은 학과의 이메일·역할·상태만 반환하고 타 학과 변경 거부", async () => {
  const list = await asUser(
    admin,
    "select * from public.career_list_members(null)",
  );
  assert.equal(list.rows.length, 5);
  assert.ok(list.rows.every((r: any) => r.user_id !== outsider));
  assert.deepEqual(Object.keys(list.rows[0]).sort(), [
    "active",
    "email",
    "role",
    "user_id",
    "version",
  ]);
  await assert.rejects(() => change(admin, outsider), /not_authorized/);
});
test("관리자: 미제출 기록·감사 이력 직접 조회 및 소속 직접 쓰기 불가", async () => {
  assert.equal(
    (await asUser(admin, "select * from public.career_drafts")).rows.length,
    0,
  );
  await assert.rejects(
    () => asUser(admin, "select * from career_private.membership_audit"),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(
        admin,
        "update public.career_memberships set role='admin' where user_id=$1",
        [student],
      ),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(admin, "select public.career_save_draft($1,0)", [
        JSON.stringify(seed().career),
      ]),
    /not_authorized/,
  );
});
test("관리자: 본인·다른 관리자 변경 및 관리자 승격 불가", async () => {
  await assert.rejects(() => change(admin, admin), /protected_account/);
  await assert.rejects(() => change(admin, admin2), /protected_account/);
  await assert.rejects(
    () => change(admin, student, "admin"),
    /invalid_member_change/,
  );
  await assert.rejects(
    () => change(admin, student, "unknown"),
    /invalid_member_change/,
  );
});
test("관리자: 역할 변경, 중복/오래된 요청 차단, 감사 이력 기록", async () => {
  await change(admin);
  const m = (
    await db.query(
      "select role,version from public.career_memberships where user_id=$1",
      [student],
    )
  ).rows[0];
  assert.deepEqual(m, { role: "teacher", version: 1 });
  await assert.rejects(() => change(admin), /membership_conflict/);
  const logs = await db.query(
    "select actor_id,target_id,old_role,new_role from career_private.membership_audit",
  );
  assert.deepEqual(logs.rows, [
    {
      actor_id: admin,
      target_id: student,
      old_role: "student",
      new_role: "teacher",
    },
  ]);
});
test("관리자: 계정 중지 즉시 서버 권한 차단, 재활성화 후 복원, 작성본 보존", async () => {
  await change(admin, student, "student", false, 1);
  assert.equal(
    (await asUser(student, "select * from public.career_drafts")).rows.length,
    0,
  );
  await assert.rejects(
    () =>
      asUser(student, "select public.career_save_draft($1,1)", [
        JSON.stringify(seed().career),
      ]),
    /not_authorized/,
  );
  await change(admin, student, "student", true, 2);
  assert.equal(
    (await asUser(student, "select * from public.career_drafts")).rows.length,
    1,
  );
});
test("관리자: 교수자 평가 기준 발행·제출본 조회 가능, 제출 전 초안은 비공개", async () => {
  const result = await asUser(
    admin,
    "select public.career_publish_criteria($1,null) as id",
    [JSON.stringify(seed().criteria.metrics)],
  );
  const criteriaId = result.rows[0].id;
  await asUser(
    student,
    "select public.career_submit_snapshot($1,true,$2,1,$3)",
    ["2026-2", crypto.randomUUID(), criteriaId],
  );
  assert.equal(
    (await asUser(admin, "select * from public.career_submissions")).rows
      .length,
    1,
  );
  assert.equal(
    (await asUser(admin, "select * from public.career_drafts")).rows.length,
    0,
  );
});
test("관리자: 50개씩 커서로 누락·중복 없이 목록 조회", async () => {
  for (let i = 0; i < 51; i++) {
    const id = crypto.randomUUID();
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      id,
      `virtual${i}@example.test`,
    ]);
    await db.query(
      "insert into public.career_memberships(user_id,department_id,role) values($1,$2,'student')",
      [id, dept],
    );
  }
  const a = await asUser(
    admin,
    "select * from public.career_list_members(null)",
  );
  const b = await asUser(
    admin,
    "select * from public.career_list_members($1)",
    [(a.rows.at(-1) as any).user_id],
  );
  assert.equal(a.rows.length, 50);
  assert.equal(b.rows.length, 6);
  assert.equal(
    new Set([...a.rows, ...b.rows].map((r: any) => r.user_id)).size,
    56,
  );
});
