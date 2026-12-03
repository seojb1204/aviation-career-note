import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { seed } from "../src/seed";
const db = new PGlite();
const dept = "10000000-0000-4000-8000-000000000001",
  other = "10000000-0000-4000-8000-000000000002";
const id = (n: number) =>
  `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const teacher = id(1),
  admin = id(2),
  outsider = id(3),
  inactive = id(4),
  student = id(10);
async function asUser(
  user: string | null,
  sql: string,
  params: unknown[] = [],
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user || "",
    ]);
    return tx.query<any>(sql, params);
  });
}
const list = (user: string | null, after: string | null = null) =>
  asUser(user, "select * from public.career_list_current_students($1)", [
    after,
  ]);
before(async () => {
  await db.exec(
    "create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;",
  );
  for (const path of [
    "db/schema.sql",
    "db/admin-roles.sql",
    "db/current-students.sql",
    "db/change-log.sql",
    "db/staff-edit.sql",
    "db/access-audit.sql",
  ])
    await db.exec(await readFile(path, "utf8"));
  await db.query(
    "insert into public.career_departments(id,name) values($1,'학과'),($2,'다른 학과')",
    [dept, other],
  );
  const members: [string, string, string, boolean][] = [
    [teacher, "teacher", dept, true],
    [admin, "admin", dept, true],
    [outsider, "teacher", other, true],
    [inactive, "teacher", dept, false],
    ...Array.from(
      { length: 51 },
      (_, i) =>
        [id(i + 10), "student", dept, true] as [
          string,
          string,
          string,
          boolean,
        ],
    ),
    [id(70), "student", other, true],
    [id(71), "student", dept, false],
  ];
  for (const [user, role, d, active] of members) {
    await db.query("insert into auth.users(id) values($1)", [user]);
    await db.query(
      "insert into public.career_memberships(user_id,role,department_id,active) values($1,$2,$3,$4)",
      [user, role, d, active],
    );
    if (role === "student")
      await db.query(
        "insert into public.career_drafts(owner_id,career,revision) values($1,$2,1)",
        [user, JSON.stringify(seed().career)],
      );
  }
});
after(() => db.close());

test('조회 감사: 세션 사용자만 기록, 타 학과/타 학생/중지 계정 거부, 로그 직접 조작 불가', async()=>{
 await asUser(teacher,'select public.career_record_access($1,$2)',['students_read',[student]]);
 await asUser(admin,'select public.career_record_access($1,$2)',['export_excel',[student]]);
 await asUser(student,'select public.career_record_access($1,$2)',['export_pdf',[student]]);
 for(const [actor,owner] of [[student,id(11)],[outsider,student],[inactive,student],[teacher,id(70)]])
  await assert.rejects(()=>asUser(actor,'select public.career_record_access($1,$2)',['export_excel',[owner]]),/not_authorized/);
 await assert.rejects(()=>asUser(teacher,'select public.career_record_access($1,$2)',['forged',[student]]),/not_authorized/);
 const rows=(await db.query<any>('select actor_id,kind,owner_ids from career_private.access_audit order by id')).rows;
 assert.deepEqual(rows.map(r=>r.actor_id),[teacher,admin,student]);
 assert.deepEqual(rows[0].owner_ids,[student]);
 await assert.rejects(()=>asUser(admin,'select * from career_private.access_audit'),/permission denied/);
 await assert.rejects(()=>asUser(student,'delete from career_private.access_audit'),/permission denied/);
});

test('교수자·관리자 학생 전체 편집: 본인 학과만, 충돌 차단, 감사 이력과 원본 제출 보존',async()=>{
 const owner=id(40), original=seed().career, edited=structuredClone(original);
 edited.profile.name='교수자가 보완한 이름';edited.profile.studentId='20261234';edited.entries[0].title='학력 보완';edited.entries.pop();
 for(const actor of [student,outsider,inactive,null])await assert.rejects(()=>asUser(actor,'select public.career_save_student($1,$2,1)',[owner,JSON.stringify(edited)]),/not_authorized/);
 for(const target of [id(70),id(71),teacher,admin])await assert.rejects(()=>asUser(teacher,'select public.career_save_student($1,$2,1)',[target,JSON.stringify(edited)]),/not_authorized/);
 await assert.rejects(()=>asUser(teacher,'select public.career_save_student($1,$2,1)',[owner,JSON.stringify({...edited,entries:[{...edited.entries[0],value:-1}]})]),/invalid_career/);
 await asUser(teacher,'select public.career_save_student($1,$2,1)',[owner,JSON.stringify(edited)]);
 assert.equal((await asUser(owner,'select career from public.career_drafts')).rows[0].career.profile.name,edited.profile.name);
 await assert.rejects(()=>asUser(owner,'select public.career_save_draft($1,1)',[JSON.stringify(original)]),/revision_conflict/);
 await assert.rejects(()=>asUser(teacher,'select public.career_save_student($1,$2,1)',[owner,JSON.stringify(original)]),/revision_conflict/);
 await asUser(admin,'select public.career_save_student($1,$2,2)',[owner,JSON.stringify(original)]);
 const audit=(await db.query<any>('select actor_id,owner_id,revision from career_private.staff_edit_audit where owner_id=$1 order by revision',[owner])).rows;
 assert.deepEqual(audit,[{actor_id:teacher,owner_id:owner,revision:2},{actor_id:admin,owner_id:owner,revision:3}]);
 await assert.rejects(()=>asUser(teacher,'select * from career_private.staff_edit_audit'),/permission denied/);
 await assert.rejects(()=>asUser(null,'select public.career_save_student($1,$2,3)',[owner,JSON.stringify(original)],'anon'),/permission denied/);
});
test("변경 로그: 본인·담당 교수자만 조회, 삭제 내용 미보관, 충돌과 실패는 기록하지 않음", async () => {
  const owner = id(11);
  const original = seed().career;
  const edited = structuredClone(original);
  edited.entries[0].title = '수정 후 제목';
  const removedId = edited.entries.at(-1)!.id;
  edited.entries.pop();
  await asUser(owner, 'select public.career_save_draft($1,1)', [JSON.stringify(edited)]);
  const query = 'select * from public.career_changes where owner_id=$1 and revision=2 order by id';
  const logs = (await asUser(owner, query, [owner])).rows;
  assert.deepEqual(logs.map(r => r.kind).sort(), ['deleted', 'edited']);
  assert.equal(logs.find(r => r.kind === 'deleted').entry_id, removedId);
  assert.deepEqual(Object.keys(logs[0]).sort(), ['changed_at','entry_id','id','kind','owner_id','revision']);
  for (const viewer of [teacher, admin]) assert.equal((await asUser(viewer, query, [owner])).rows.length, 2);
  for (const viewer of [student, outsider, inactive, null]) assert.equal((await asUser(viewer, query, [owner])).rows.length, 0);
  await assert.rejects(() => asUser(owner, 'delete from public.career_changes'), /permission denied/);
  await assert.rejects(() => asUser(owner, 'select public.career_save_draft($1,1)', [JSON.stringify(original)]), /revision_conflict/);
  await asUser(owner, 'select public.career_save_draft($1,2)', [JSON.stringify(edited)]);
  assert.equal((await asUser(owner, 'select * from public.career_changes where owner_id=$1 and revision>=2', [owner])).rows.length, 2);
});
test("최신 조회: 같은 학과 교수자·관리자만 조회, 50건 커서, 다른 학과·비활성 학생 제외", async () => {
  const first = (await list(teacher)).rows;
  assert.equal(first.length, 50);
  const second = (await list(teacher, first.at(-1).owner_id)).rows;
  assert.equal(second.length, 1);
  assert.equal(new Set([...first, ...second].map((s) => s.owner_id)).size, 51);
  assert.equal((await list(admin)).rows.length, 50);
  const others = (await list(outsider)).rows;
  assert.deepEqual(
    others.map((s) => s.owner_id),
    [id(70)],
  );
});
test("최신 조회: 학생·익명·비활성 교수자 거부, 직접 작성본 조회와 수정 권한은 확대하지 않음", async () => {
  for (const user of [student, inactive, null])
    await assert.rejects(() => list(user), /not_authorized/);
  await assert.rejects(
    () =>
      asUser(
        null,
        "select * from public.career_list_current_students(null)",
        [],
        "anon",
      ),
    /permission denied/,
  );
  assert.equal(
    (await asUser(teacher, "select * from public.career_drafts")).rows.length,
    0,
  );
  await assert.rejects(
    () => asUser(teacher, "update public.career_drafts set revision=999"),
    /permission denied/,
  );
  await db.query("update auth.users set raw_user_meta_data=$2 where id=$1", [
    student,
    JSON.stringify({ role: "teacher" }),
  ]);
  await assert.rejects(() => list(student), /not_authorized/);
});
test("최신 조회: 미제출·목표 미등록 상태에서도 800→900 추가와 오입력 수정 반영, 과거 제출본 보존", async () => {
  const c = seed().career;
  c.entries = [
    {
      ...c.entries.find((e) => e.category === "language")!,
      id: "nov",
      title: "TOEIC 11월",
      start: "2026-11-01",
      value: 800,
    },
  ];
  await asUser(student, "select public.career_save_draft($1,1)", [
    JSON.stringify(c),
  ]);
  assert.equal((await list(teacher)).rows[0].career.entries[0].value, 800);
  const criteria = (
    await asUser(
      teacher,
      "select public.career_publish_criteria($1,null) as id",
      [JSON.stringify(seed().criteria.metrics)],
    )
  ).rows[0].id;
  await asUser(
    student,
    "select public.career_submit_snapshot('2026-2',true,$1,2,$2)",
    [id(90), criteria],
  );
  c.entries.push({
    ...c.entries[0],
    id: "dec",
    title: "TOEIC 12월",
    start: "2026-12-01",
    value: 900,
  });
  await asUser(student, "select public.career_save_draft($1,2)", [
    JSON.stringify(c),
  ]);
  let current = (await list(teacher)).rows[0];
  assert.deepEqual(
    current.career.entries.map((e: any) => e.value),
    [800, 900],
  );
  c.entries[1].value = 905;
  await asUser(student, "select public.career_save_draft($1,3)", [
    JSON.stringify(c),
  ]);
  current = (await list(teacher)).rows[0];
  assert.deepEqual(
    current.career.entries.map((e: any) => [e.id, e.value]),
    [
      ["nov", 800],
      ["dec", 905],
    ],
  );
  const old = (
    await asUser(teacher, "select career from public.career_submissions")
  ).rows[0].career;
  assert.equal(old.entries.length, 1);
  assert.equal(old.entries[0].value, 800);
  await db.query(
    "update public.career_memberships set active=false where user_id=$1",
    [student],
  );
  assert.ok(!(await list(teacher)).rows.some((s) => s.owner_id === student));
  await db.query(
    "update public.career_memberships set active=true where user_id=$1",
    [student],
  );
});
