import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {JSDOM} from 'jsdom';
import CurrentStudents from '../src/CurrentStudents';
import {seed} from '../src/seed';
test('교수자 편집: 이름·학번 보완, 충돌 시 입력 유지, 성공 후 상세 갱신',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://example.test'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,localStorage:dom.window.localStorage,ResizeObserver:class{observe(){} disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 const {render,fireEvent,act,cleanup}=await import('@testing-library/react');
 const s=seed();s.career.profile.name='';s.career.profile.studentId='';
 let record={owner_id:'student-one',career:s.career,revision:3,updated_at:''};let fail=true;let calls=0;
 const backend={listCurrentStudents:async()=>[structuredClone(record)],saveStudent:async(current:typeof record,career:typeof s.career)=>{
  calls++;assert.equal(current.owner_id,'student-one');assert.equal(current.revision,3);
  if(fail)throw Error('다른 화면에서 기록이 변경되었습니다.');
  record={...current,career,revision:4};return record;
 }};
 const ui=render(React.createElement(CurrentStudents,{backend,demo:[],criteria:s.criteria,viewerKey:'teacher-one'}));
 try{
  await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  await act(async()=>{fireEvent.click(ui.getByRole('button',{name:'이름 미입력 기록 보기'}));});
  fireEvent.click(ui.getByRole('button',{name:'기본정보·기록 편집'}));
  await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  fireEvent.change(ui.getByLabelText('이름',{exact:true}),{target:{value:'보완 학생'}});
  fireEvent.change(ui.getByLabelText('학번',{exact:true}),{target:{value:'20261234'}});
  await act(async()=>{fireEvent.click(ui.getByRole('button',{name:'전체 저장'}));});
  assert.equal(calls,1);assert.ok(ui.getByText('다른 화면에서 기록이 변경되었습니다.'));
  assert.equal((ui.getByLabelText('이름',{exact:true}) as HTMLInputElement).value,'보완 학생');
  fail=false;await act(async()=>{fireEvent.click(ui.getByRole('button',{name:'전체 저장'}));});
  assert.equal(calls,2);assert.equal(record.career.profile.studentId,'20261234');
  assert.ok(ui.getByRole('heading',{name:'보완 학생의 최신 기록'}));assert.equal(ui.queryByRole('dialog'),null);
 }finally{cleanup();dom.window.close();}
});
