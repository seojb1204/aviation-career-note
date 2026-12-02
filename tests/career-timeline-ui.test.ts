import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import { Timeline } from "../src/CareerTimeline";
import { seed } from "../src/seed";

test("timeline hides zoom controls, keeps selectable education, and handles wheel, drag, pinch and reset", async () => {
 const dom = new JSDOM("<!doctype html><body></body>");
 Object.assign(globalThis, {window:dom.window, document:dom.window.document, HTMLElement:dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT:true,
   ResizeObserver: class { observe() {} disconnect() {} }});
 const {render, fireEvent, act, cleanup} = await import("@testing-library/react");
 try {
  const ui=render(React.createElement(Timeline,{career:seed().career}));
  const chart=ui.getByRole("region",{name:"커리어 흐름 그래프"});
  const scale=()=>Number(chart.getAttribute("data-scale")), offset=()=>Number(chart.getAttribute("data-offset"));
  assert.equal(scale(),1);
  assert.equal(ui.queryByRole("button",{name:/전체 보기|시간축 확대|시간축 축소|그래프 확대/}),null);
  assert.ok(ui.container.querySelector("rect.education-band"));
  const education=ui.getAllByRole("button",{name:/^학력:/})[0];
  fireEvent.click(education);
  assert.equal(education.getAttribute("aria-pressed"),"true");
  fireEvent.wheel(chart,{deltaY:-450,clientX:380});
  assert.ok(scale()>2);
  const before=offset();
  function pointer(type:string,x:number) {
   const ev=new dom.window.Event(type,{bubbles:true,cancelable:true});
   Object.assign(ev,{pointerType:"mouse",pointerId:10,button:0,buttons:type==="pointerup"?0:1,clientX:x});
   fireEvent(chart,ev);
  }
  await act(async()=>{pointer("pointerdown",380);pointer("pointermove",300);pointer("pointerup",300);});
  assert.ok(offset()>before);
  fireEvent.keyDown(chart,{key:"Home"});assert.equal(scale(),1);
  const touch=(clientX:number,clientY=50)=>({clientX,clientY});
  await act(async()=>{fireEvent.touchStart(chart,{touches:[touch(320),touch(360)]});fireEvent.touchMove(chart,{touches:[touch(260),touch(420)]});fireEvent.touchEnd(chart,{touches:[]});});
  assert.equal(scale(),4);
  const pinchOffset=offset();
  await act(async()=>{fireEvent.touchStart(chart,{touches:[touch(370)]});fireEvent.touchMove(chart,{touches:[touch(300)]});fireEvent.touchEnd(chart,{touches:[]});});
  assert.ok(offset()>pinchOffset);
  await act(async()=>{fireEvent.touchStart(chart,{touches:[touch(260),touch(420)]});fireEvent.touchMove(chart,{touches:[touch(325),touch(355)]});fireEvent.touchEnd(chart,{touches:[]});});
  assert.equal(scale(),1);assert.equal(offset(),0);
 } finally {cleanup();dom.window.close();}
});
