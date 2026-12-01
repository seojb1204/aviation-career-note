import test from 'node:test';
import assert from 'node:assert/strict';
import { careerAt, metricStatus, metricSummary, personalCsv } from '../src/reporting';
import { emptyCareer } from '../src/backend';
import { defaultMetrics, actual, type Career } from '../src/domain';
const withGpa = (value: number | null): Career => ({...emptyCareer(),entries:[{id:'e',category:'education',title:'학교',organization:'',subtype:'대학교',start:'2026-03-01',end:'',ongoing:true,value,scale:4.5,description:''}]});
test('승인된 정책: 학과 평균은 미입력도 0으로 포함하고 전체 학생을 분모로 사용', () => {
 const m = defaultMetrics[0];
 const s = metricSummary([withGpa(null),withGpa(0),withGpa(4),withGpa(4.5)],m);
 assert.equal(s.total,4); assert.equal(s.registered,4); assert.equal(s.missing,0);
 assert.equal(s.average,8.5/4); assert.equal(s.achieved,2); assert.equal(s.exceeded,1);
 assert.equal(metricStatus(withGpa(0),m),'미달성');
 assert.equal(metricStatus(withGpa(null),m),'미달성');
});
test('기간 비교는 미래 활동과 현재 미보유 확인값을 과거에 적용하지 않는다', () => {
 const c = withGpa(4); c.confirmed=['certificate'];
 assert.equal(actual(careerAt(c,'2026-02-28'),defaultMetrics[0]),0);
 assert.equal(actual(careerAt(c,'2026-03-01'),defaultMetrics[0]),4);
 assert.deepEqual(careerAt(c,'2026-02-28').confirmed,[]);
 assert.equal(c.entries.length,1);
});
test('CSV는 쉼표·줄바꿈·따옴표를 보존하고 스프레드시트 수식 실행을 방지', () => {
 const c=withGpa(0); c.entries[0].title='=HYPERLINK("bad")'; c.entries[0].description='A,B\nC';
 const csv=personalCsv(c);
 assert.ok(csv.startsWith('\uFEFF')); assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
 assert.ok(csv.includes('"A,B\nC"')); assert.ok(csv.includes('"0"'));
});
