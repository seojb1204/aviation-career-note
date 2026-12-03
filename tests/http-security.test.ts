import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

test('로그아웃은 편집 캐시만 삭제하며 이후 임시 쓰기를 차단한다', async()=>{
 const dom=new JSDOM('',{url:'https://example.test'});
 (globalThis as any).window=dom.window;
 const {writeEditing,clearEditingCaches}=await import('../src/editingDraft');
 const draft={base:{},profile:{name:'fake'},rows:[],confirmed:[],paste:'',savedAt:''};
 writeEditing('student',draft);writeEditing('staff:teacher:student',draft);
 dom.window.localStorage.setItem('career-note-demo','keep');
 dom.window.sessionStorage.setItem('career-note:editing:other','fake');
 clearEditingCaches();
 assert.equal(dom.window.localStorage.getItem('career-note:editing:student'),null);
 assert.equal(dom.window.localStorage.getItem('career-note:editing:staff:teacher:student'),null);
 assert.equal(dom.window.sessionStorage.getItem('career-note:editing:other'),null);
 assert.equal(dom.window.localStorage.getItem('career-note-demo'),'keep');
 assert.throws(()=>writeEditing('student',draft),/로그아웃/);
 dom.window.close();delete (globalThis as any).window;
});

test('과거 제출은 페이지를 모두 읽고 날짜 순으로 보존한다', async()=>{
 const {createHttpBackend}=await import('../src/httpBackend');
 const calls:string[]=[];
 const row=(id:string,date:string)=>({id,owner_id:'owner',career:{profile:{studentId:'fake'}},submitted_at:date});
 const original=globalThis.fetch;
 globalThis.fetch=(async(url:string)=>{calls.push(url);return {status:200,ok:true,json:async()=>url==='/api/workspace'?{role:'student',userId:'owner',departmentId:'d',draft:null,criteria:null,snapshots:[row('a','2026-01-01')],snapshotAfter:'a'}:{snapshots:[row('b','2026-02-01')],snapshotAfter:null}};}) as any;
 try {const w=await createHttpBackend().load();assert.deepEqual(w.state.submissions.map(s=>s.id),['b','a']);assert.equal(calls.length,2);}finally{globalThis.fetch=original;}
});
