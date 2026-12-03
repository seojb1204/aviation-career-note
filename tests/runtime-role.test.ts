import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('실행 계정은 테이블 소유권·RLS 우회 없이 인증과 역할 전환만 수행한다',async()=>{
 const db=new PGlite();
 try {
  for(const file of ['server/bootstrap.sql','db/schema.sql','server/editing-drafts.sql','server/least-privilege.sql'])await db.exec(await readFile(file,'utf8'));
  const uid='20000000-0000-4000-8000-000000000001';
  await db.exec('set role career_runtime');
  await db.query("insert into auth.users(id,email) values($1,'fake@example.test')",[uid]);
  assert.equal((await db.query('select * from auth.users')).rows.length,1);
  assert.equal((await db.query('select * from public.career_memberships')).rows.length,0);
  await assert.rejects(()=>db.exec('drop table public.career_drafts'),/owner/);
  await assert.rejects(()=>db.exec('select * from public.career_drafts'),/permission denied/);
  await db.exec('set role authenticated');
  await assert.rejects(()=>db.exec('select * from auth.users'),/permission denied/);
  await assert.rejects(()=>db.exec('select * from career_private.editing_drafts'),/permission denied/);
 }finally{await db.close();}
});
