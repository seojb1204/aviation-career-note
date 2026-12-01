import test from 'node:test';
import assert from 'node:assert/strict';
import {careerFlow} from '../src/careerFlow';
import {seed} from '../src/seed';
test('선택 시안: 모든 기록 유지, 기간 좌표와 연도축 및 이름 겹침 방지',()=>{
 const c=seed().career, l=careerFlow(c.entries,'2026-12-01');
 assert.equal(l.items.length,c.entries.length);
 assert.ok(l.height<450,`compact height ${l.height}`);
 for(const a of l.items){assert.ok(a.x>=40&&a.x<=l.width-40);assert.ok(a.end>=a.x);for(const b of l.items){if(a===b||a.tier!==b.tier)continue;assert.ok(a.labelX+a.labelWidth+8<b.labelX||b.labelX+b.labelWidth+8<a.labelX);}}
});
test('빈 기록과 같은 날짜 100건에도 누락 없이 유효 좌표 생성',()=>{
 assert.equal(careerFlow([],'2026-12-01').items.length,0);
 const base=seed().career.entries[0];
 const entries=Array.from({length:100},(_,i)=>({...base,id:String(i),start:'2026-05-01',end:'2026-05-02'}));
 const l=careerFlow(entries,'2026-12-01');assert.equal(l.items.length,100);assert.ok(l.items.every(x=>Number.isFinite(x.x)&&x.labelX>=0));
});
