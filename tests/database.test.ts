import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { seed } from "../src/seed";
import { parseClipboard, reviewBulk } from "../src/bulk";
const db = new PGlite();
const dept = "10000000-0000-4000-8000-000000000001",
  otherDept = "10000000-0000-4000-8000-000000000002";
const studentA = "20000000-0000-4000-8000-000000000001",
  studentB = "20000000-0000-4000-8000-000000000002",
  teacher = "20000000-0000-4000-8000-000000000003",
  otherTeacher = "20000000-0000-4000-8000-000000000004",
  inactive = "20000000-0000-4000-8000-000000000005";
let criteriaId: string;
let snapshotId: string;
let revision = 1;
const initial = seed();
const requestId = "40000000-0000-4000-8000-000000000001";
async function asUser<T = any>(
  id: string | null,
  fn: (tx: any) => Promise<T>,
  role = "authenticated",
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      id || "",
    ]);
    return fn(tx);
  });
}
before(async () => {
  await db.exec(
    `create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`,
  );
  await db.exec(await readFile("db/schema.sql", "utf8")).catch((e) => {
    throw new Error(`Schema: ${e.message}; position ${e.position}`);
  });
  await db.query(
    "insert into public.career_departments(id,name) values($1,$2),($3,$4)",
    [dept, "가상 학과", otherDept, "다른 학과"],
  );
  for (const [id, role, department, active] of [
    [studentA, "student", dept, true],
    [studentB, "student", dept, true],
    [teacher, "teacher", dept, true],
    [otherTeacher, "teacher", otherDept, true],
    [inactive, "student", dept, false],
  ]) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query(
      "insert into public.career_memberships(user_id,role,department_id,active) values($1,$2,$3,$4)",
      [id, role, department, active],
    );
  }
  criteriaId = await asUser(
    teacher,
    async (tx) =>
      (
        await tx.query("select public.career_publish_criteria($1,null) as id", [
          JSON.stringify(initial.criteria.metrics),
        ])
      ).rows[0].id,
  );
  await asUser(studentA, (tx) =>
    tx.query("select public.career_save_draft($1,0)", [
      JSON.stringify(initial.career),
    ]),
  );
  await asUser(studentB, (tx) =>
    tx.query("select public.career_save_draft($1,0)", [
      JSON.stringify({
        ...initial.career,
        profile: { ...initial.career.profile, name: "가상 B", studentId: "B" },
      }),
    ]),
  );
});
after(() => db.close());
test("DB: 일괄 저장은 한 번에 반영하고 잘못된 행·동일 버전 재요청은 전체 거부", async () => {
  const before = (
    await asUser(studentB, (tx) =>
      tx.query("select career,revision from public.career_drafts"),
    )
  ).rows[0];
  const extra = reviewBulk(
    parseClipboard(
      "자격증\t일괄 인증\t가상 기관\t2026-01-01\n봉사활동\t일괄 봉사\t가상 기관\t2026-01-02\t2026-01-02\t4",
    ),
    before.career.entries,
  ).entries;
  const career = {
    ...before.career,
    entries: [...before.career.entries, ...extra],
  };
  const invalid = structuredClone(career);
  invalid.entries.at(-1)!.end = "2020-01-01";
  await assert.rejects(
    () =>
      asUser(studentB, (tx) =>
        tx.query("select public.career_save_draft($1,$2)", [
          JSON.stringify(invalid),
          before.revision,
        ]),
      ),
    /invalid_career/,
  );
  const unchanged = (
    await asUser(studentB, (tx) =>
      tx.query("select career,revision from public.career_drafts"),
    )
  ).rows[0];
  assert.deepEqual(unchanged, before);
  await asUser(studentB, (tx) =>
    tx.query("select public.career_save_draft($1,$2)", [
      JSON.stringify(career),
      before.revision,
    ]),
  );
  await assert.rejects(
    () =>
      asUser(studentB, (tx) =>
        tx.query("select public.career_save_draft($1,$2)", [
          JSON.stringify(career),
          before.revision,
        ]),
      ),
    /revision_conflict/,
  );
  const after = (
    await asUser(studentB, (tx) =>
      tx.query("select career,revision from public.career_drafts"),
    )
  ).rows[0];
  assert.equal(after.career.entries.length, before.career.entries.length + 2);
  assert.equal(after.revision, before.revision + 1);
});
test("DB: 학생 A는 본인 작성본만 조회, 학생 B 작성본은 0건", async () => {
  const own = await asUser(studentA, (tx) =>
    tx.query("select owner_id from public.career_drafts"),
  );
  assert.equal(own.rows.length, 1);
  assert.equal(own.rows[0].owner_id, studentA);
  const other = await asUser(studentA, (tx) =>
    tx.query("select * from public.career_drafts where owner_id=$1", [
      studentB,
    ]),
  );
  assert.equal(other.rows.length, 0);
});
test("DB: 교수자도 미제출 작성본 직접 조회 불가", async () =>
  assert.equal(
    (
      await asUser(teacher, (tx) =>
        tx.query("select * from public.career_drafts"),
      )
    ).rows.length,
    0,
  ));
test("DB: 비로그인 사용자는 테이블·공개 RPC 모두 거부", async () => {
  await assert.rejects(
    () =>
      asUser(
        null,
        (tx) => tx.query("select * from public.career_drafts"),
        "anon",
      ),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(
        null,
        (tx) =>
          tx.query("select public.career_save_draft($1,0)", [
            JSON.stringify(initial.career),
          ]),
        "anon",
      ),
    /permission denied/,
  );
});
test("DB: 학생의 역할 변경·다른 학생 작성본 변경·직접 삽입 거부", async () => {
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query(
          "update public.career_memberships set role='teacher' where user_id=$1",
          [studentA],
        ),
      ),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query(
          "update public.career_drafts set revision=20 where owner_id=$1",
          [studentB],
        ),
      ),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query(
          "insert into public.career_drafts(owner_id,career) values($1,$2)",
          [teacher, JSON.stringify(initial.career)],
        ),
      ),
    /permission denied/,
  );
});
test("DB: user_metadata의 teacher 위조로 권한 획득 불가", async () => {
  await db.query(
    `update auth.users set raw_user_meta_data='{"role":"teacher"}' where id=$1`,
    [studentA],
  );
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query("select public.career_publish_criteria($1,$2)", [
          JSON.stringify(initial.criteria.metrics),
          criteriaId,
        ]),
      ),
    /not_authorized/,
  );
});
test("DB: 역할에 맞지 않는 쓰기와 비활성 계정 거부", async () => {
  await assert.rejects(
    () =>
      asUser(teacher, (tx) =>
        tx.query("select public.career_save_draft($1,0)", [
          JSON.stringify(initial.career),
        ]),
      ),
    /not_authorized/,
  );
  await assert.rejects(
    () =>
      asUser(inactive, (tx) =>
        tx.query("select public.career_save_draft($1,0)", [
          JSON.stringify(initial.career),
        ]),
      ),
    /not_authorized/,
  );
  assert.equal(
    (
      await asUser(inactive, (tx) =>
        tx.query("select * from public.career_drafts"),
      )
    ).rows.length,
    0,
  );
});
test("DB: 역전 기간·음수·중복·잘못된 날짜를 서버에서도 거부", async () => {
  for (const invalid of [
    {
      ...initial.career,
      entries: [{ ...initial.career.entries[0], end: "2010-01-01" }],
    },
    {
      ...initial.career,
      entries: [{ ...initial.career.entries[0], value: -1 }],
    },
    {
      ...initial.career,
      entries: [initial.career.entries[0], initial.career.entries[0]],
    },
    {
      ...initial.career,
      entries: [{ ...initial.career.entries[0], start: "2026-02-30" }],
    },
  ])
    await assert.rejects(
      () =>
        asUser(studentA, (tx) =>
          tx.query("select public.career_save_draft($1,1)", [
            JSON.stringify(invalid),
          ]),
        ),
      /invalid_career/,
    );
});
test("DB: 0은 허용하고 미입력 null을 보존", async () => {
  const c = structuredClone(initial.career);
  c.entries.find((e) => e.category === "volunteer")!.value = 0;
  await asUser(studentA, (tx) =>
    tx.query("select public.career_save_draft($1,1)", [JSON.stringify(c)]),
  );
  revision = 2;
  const saved = (
    await asUser(studentA, (tx) =>
      tx.query("select career from public.career_drafts"),
    )
  ).rows[0].career;
  assert.equal(
    saved.entries.find((e: any) => e.category === "volunteer").value,
    0,
  );
  assert.equal(saved.entries[0].value, null);
});
test("DB: 오래된 revision 저장 거부", async () =>
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query("select public.career_save_draft($1,1)", [
          JSON.stringify(initial.career),
        ]),
      ),
    /revision_conflict/,
  ));
test("DB: 동의 없는 제출·잘못된 학기·오래된 기준 제출 거부", async () => {
  for (const [semester, consent, expected] of [
    ["2026-2", false, criteriaId],
    ["2026-3", true, criteriaId],
    ["2026-2", true, "30000000-0000-4000-8000-000000000099"],
  ])
    await assert.rejects(
      () =>
        asUser(studentA, (tx) =>
          tx.query("select public.career_submit_snapshot($1,$2,$3,$4,$5)", [
            semester,
            consent,
            requestId,
            revision,
            expected,
          ]),
        ),
      /invalid_consent_or_semester|criteria_conflict/,
    );
});
test("DB: 제출은 서버 작성본 복사, 동일 요청은 새 기록 없이 같은 ID", async () => {
  snapshotId = (
    await asUser(studentA, (tx) =>
      tx.query("select public.career_submit_snapshot($1,true,$2,$3,$4) as id", [
        "2026-2",
        requestId,
        revision,
        criteriaId,
      ]),
    )
  ).rows[0].id;
  const second = (
    await asUser(studentA, (tx) =>
      tx.query("select public.career_submit_snapshot($1,true,$2,$3,$4) as id", [
        "2026-2",
        requestId,
        revision,
        criteriaId,
      ]),
    )
  ).rows[0].id;
  assert.equal(snapshotId, second);
  assert.equal(
    (
      await asUser(studentA, (tx) =>
        tx.query("select * from public.career_submissions"),
      )
    ).rows.length,
    1,
  );
});
test("DB: 소속 교수자는 제출본 조회, 학생 B·다른 학과 교수자는 차단", async () => {
  assert.equal(
    (
      await asUser(teacher, (tx) =>
        tx.query("select * from public.career_submissions"),
      )
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await asUser(studentB, (tx) =>
        tx.query("select * from public.career_submissions"),
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await asUser(otherTeacher, (tx) =>
        tx.query("select * from public.career_submissions"),
      )
    ).rows.length,
    0,
  );
});
test("DB: 학생·교수자의 제출본 UPDATE·DELETE·직접 INSERT 거부", async () => {
  for (const user of [studentA, teacher]) {
    await assert.rejects(
      () =>
        asUser(user, (tx) =>
          tx.query(
            "update public.career_submissions set semester='2027-1' where id=$1",
            [snapshotId],
          ),
        ),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        asUser(user, (tx) =>
          tx.query("delete from public.career_submissions where id=$1", [
            snapshotId,
          ]),
        ),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        asUser(user, (tx) =>
          tx.query(
            "insert into public.career_submissions select * from public.career_submissions where id=$1",
            [snapshotId],
          ),
        ),
      /permission denied/,
    );
  }
});
test("DB: 작성본·기준을 바꿔도 과거 제출본과 기준 불변", async () => {
  const c = structuredClone(initial.career);
  c.profile.name = "변경 후";
  await asUser(studentA, (tx) =>
    tx.query("select public.career_save_draft($1,$2)", [
      JSON.stringify(c),
      revision,
    ]),
  );
  revision++;
  const metrics = structuredClone(initial.criteria.metrics);
  metrics[0].target = 3;
  await asUser(teacher, (tx) =>
    tx.query("select public.career_publish_criteria($1,$2)", [
      JSON.stringify(metrics),
      criteriaId,
    ]),
  );
  const snap = (
    await asUser(teacher, (tx) =>
      tx.query("select * from public.career_submissions where id=$1", [
        snapshotId,
      ]),
    )
  ).rows[0];
  assert.equal(snap.career.profile.name, "김하늘");
  assert.equal(snap.criteria.metrics[0].target, 4);
  assert.match(snap.career.asOf, /^\d{4}-\d{2}-\d{2}$/);
});
test("DB: 과거 평가 기준 수정·삭제 거부", async () => {
  await assert.rejects(
    () =>
      asUser(teacher, (tx) =>
        tx.query(
          "update public.career_criteria_versions set criteria='{}' where id=$1",
          [criteriaId],
        ),
      ),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      asUser(teacher, (tx) =>
        tx.query("delete from public.career_criteria_versions where id=$1", [
          criteriaId,
        ]),
      ),
    /permission denied/,
  );
});
test("DB: 데이터 재조회와 권한 변경 후 접근 차단", async () => {
  const saved = (
    await asUser(studentA, (tx) =>
      tx.query("select career,revision from public.career_drafts"),
    )
  ).rows[0];
  assert.equal(saved.career.profile.name, "변경 후");
  assert.equal(saved.revision, 3);
  await db.query(
    "update public.career_memberships set active=false where user_id=$1",
    [studentA],
  );
  assert.equal(
    (
      await asUser(studentA, (tx) =>
        tx.query("select * from public.career_submissions"),
      )
    ).rows.length,
    0,
  );
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query("select public.career_save_draft($1,3)", [
          JSON.stringify(initial.career),
        ]),
      ),
    /not_authorized/,
  );
});

test("DB: 모든 사용자 테이블 RLS 활성화 및 공개 Definer 함수 없음", async () => {
  const tables = await db.query<{ relname: string; relrowsecurity: boolean }>(
    "select relname,relrowsecurity from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='public' and c.relkind='r' and c.relname like 'career_%'",
  );
  assert.equal(tables.rows.length, 5);
  assert.ok(tables.rows.every((t) => t.relrowsecurity));
  const unsafe = await db.query(
    "select p.proname from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='public' and p.proname like 'career_%' and p.prosecdef",
  );
  assert.equal(unsafe.rows.length, 0);
  const def = await db.query<{ proconfig: string[] }>(
    "select proconfig from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='career_private' and p.prosecdef",
  );
  assert.equal(def.rows.length, 3);
  assert.ok(
    def.rows.every((f) =>
      f.proconfig.some((c) => c.startsWith("search_path=")),
    ),
  );
});
test("DB: 같은 요청 ID를 다른 제출 내용에 재사용하면 거부", async () => {
  await db.query(
    "update public.career_memberships set active=true where user_id=$1",
    [studentA],
  );
  await assert.rejects(
    () =>
      asUser(studentA, (tx) =>
        tx.query("select public.career_submit_snapshot($1,true,$2,$3,$4)", [
          "2027-1",
          requestId,
          2,
          criteriaId,
        ]),
      ),
    /request_id_conflict/,
  );
});
test("DB: 새 요청으로 재제출하면 새 제출본 생성, 이전 이력 유지", async () => {
  const current = (
    await asUser(studentA, (tx) =>
      tx.query(
        "select id from public.career_criteria_versions order by version_no desc limit 1",
      ),
    )
  ).rows[0].id;
  await asUser(studentA, (tx) =>
    tx.query("select public.career_submit_snapshot($1,true,$2,$3,$4)", [
      "2027-1",
      "40000000-0000-4000-8000-000000000002",
      revision,
      current,
    ]),
  );
  const rows = (
    await asUser(teacher, (tx) =>
      tx.query(
        "select career,criteria from public.career_submissions order by submitted_at",
      ),
    )
  ).rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].career.profile.name, "김하늘");
  assert.equal(rows[1].career.profile.name, "변경 후");
  assert.equal(rows[1].criteria.metrics[0].target, 3);
});
