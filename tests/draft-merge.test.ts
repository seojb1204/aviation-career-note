import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeDraft} from '../src/mergeDraft';
import {seed} from '../src/seed';
test('임시본 병합: 서로 다른 수정은 모두 보존, 같은 기록 충돌은 명시 선택 필요',()=>{
 const base=seed().career,mine=structuredClone(base),latest=structuredClone(base);
 mine.profile.phone='010-1111-1111';latest.profile.name='최신 이름';
 mine.entries[0].title='내 학교';latest.entries[0].title='다른 학교';
 const result=mergeDraft(base,mine,latest);assert.equal(result.conflicts.length,1);
 assert.equal(result.career.profile.phone,mine.profile.phone);assert.equal(result.career.profile.name,latest.profile.name);
 const selected=mergeDraft(base,mine,latest,{[result.conflicts[0].key]:'mine'});
 assert.equal(selected.conflicts.length,0);assert.equal(selected.career.entries[0].title,'내 학교');
 assert.notEqual(base.entries[0].title,'내 학교');
});
test('임시본 병합: 최신 삭제는 자동 복원하지 않고 양쪽 신규 기록 보존',()=>{
 const base=seed().career,mine=structuredClone(base),latest=structuredClone(base);
 const removed=latest.entries.shift()!;mine.entries.push({...base.entries[0],id:'mine-new'});latest.entries.push({...base.entries[0],id:'latest-new'});
 const r=mergeDraft(base,mine,latest);assert.equal(r.conflicts.length,0);assert.ok(!r.career.entries.some(e=>e.id===removed.id));assert.ok(r.career.entries.some(e=>e.id==='mine-new'));assert.ok(r.career.entries.some(e=>e.id==='latest-new'));
});
