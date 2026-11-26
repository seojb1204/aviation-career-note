import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const ids = {
  student: "90000000-0000-4000-8000-000000000001",
  forged: "90000000-0000-4000-8000-000000000002",
  unverified: "90000000-0000-4000-8000-000000000003",
  teacher: "90000000-0000-4000-8000-000000000004",
  inactive: "90000000-0000-4000-8000-000000000005",
};
const department = "91000000-0000-4000-8000-000000000001";
async function asUser(
  id: string | null,
  query = "select public.career_enroll_google_student()",
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      id || "",
    ]);
    return tx.query(query);
  });
}
before(async () => {
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create table auth.identities(user_id uuid references auth.users(id),provider text);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(await readFile("db/schema.sql", "utf8"));
  await db.query(
    "insert into public.career_departments(id,name) values($1,$2)",
    [department, "가상 학과"],
  );
  await db.exec(await readFile("db/google-enrollment.sql", "utf8"));
  for (const [name, id] of Object.entries(ids)) {
    await db.query(
      "insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values($1,$2,$3)",
      [
        id,
        name === "unverified" ? null : new Date(),
        JSON.stringify({ provider: "google", role: "teacher" }),
      ],
    );
    if (name !== "forged")
      await db.query(
        "insert into auth.identities(user_id,provider) values($1,'google')",
        [id],
      );
  }
  await db.query(
    "insert into public.career_memberships(user_id,department_id,role,active) values($1,$3,'teacher',true),($2,$3,'student',false)",
    [ids.teacher, ids.inactive, department],
  );
});
after(() => db.close());
test("Google 가입: 비로그인과 인증 UUID 없는 요청 거부", async () => {
  await assert.rejects(asUser(null, undefined, "anon"), /permission denied/);
  await assert.rejects(asUser(null), /not_authorized/);
});
test("Google 가입: 수정 가능한 metadata의 provider/role 위조로 가입 불가", async () => {
  await assert.rejects(asUser(ids.forged), /verified_google_account_required/);
});
test("Google 가입: 이메일 인증되지 않은 계정은 거부", async () => {
  await assert.rejects(
    asUser(ids.unverified),
    /verified_google_account_required/,
  );
});
test("Google 가입: 검증된 신규 Google 계정은 학생만 생성, 반복 요청은 한 번만 등록", async () => {
  await asUser(ids.student);
  await asUser(ids.student);
  const result = await asUser(
    ids.student,
    "select user_id,role,active,department_id from public.career_memberships",
  );
  assert.deepEqual(result.rows, [
    {
      user_id: ids.student,
      role: "student",
      active: true,
      department_id: department,
    },
  ]);
});
test("Google 가입: 기존 교수자 권한 및 중지 상태를 변경하지 않음", async () => {
  await asUser(ids.teacher);
  await asUser(ids.inactive);
  const teacher = await asUser(
    ids.teacher,
    "select role,active from public.career_memberships",
  );
  const inactive = await asUser(
    ids.inactive,
    "select role,active from public.career_memberships",
  );
  assert.deepEqual(teacher.rows, [{ role: "teacher", active: true }]);
  assert.deepEqual(inactive.rows, [{ role: "student", active: false }]);
});
test("Google 가입: 학생이 기본 학과 설정에 접근하거나 가입 함수를 다른 사용자 ID로 호출할 수 없음", async () => {
  await assert.rejects(
    asUser(ids.student, "select * from career_private.enrollment_settings"),
    /permission denied/,
  );
  await assert.rejects(
    asUser(
      ids.student,
      `select public.career_enroll_google_student('${ids.teacher}'::uuid)`,
    ),
    /does not exist/,
  );
});
