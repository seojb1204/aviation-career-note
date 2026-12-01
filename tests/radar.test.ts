import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { Radar } from '../src/Charts';
import { actual, defaultMetrics, type Career, type Criteria } from '../src/domain';

const career: Career = {
  profile: { name: '', studentId: '', department: '', grade: '', email: '', phone: '' },
  confirmed: [],
  entries: [{ id: 'gpa', category: 'education', title: '대학', organization: '',
    subtype: '대학교', value: 3.4, scale: 4.5, start: '2026-03-01', end: '', ongoing: true, description: '' }],
};
const criteria: Criteria = { version: 'test', scope: { grade: null, airline: null }, metrics: [
  { ...defaultMetrics[0], target: 4 },
  { ...defaultMetrics[0], id: 'three', name: '300% 항목', target: 3.4 / 3 },
  { ...defaultMetrics[0], id: 'six', name: '600% 항목', target: 3.4 / 6 },
] };

test('600% 초과 달성도 그래프 100% 안에 표시하며 85% 및 원본 달성률을 보존한다', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(Radar, { career, criteria })));
  const svg = dom.window.document.querySelector('svg')!;
  assert.match(svg.getAttribute('aria-label')!, /최대 눈금 100%/);
  assert.match(dom.window.document.body.textContent!, /300% · 초과 달성/);
  assert.match(dom.window.document.body.textContent!, /600% · 초과 달성/);
  const points = [...svg.querySelectorAll('circle')];
  const radii = points.map(p => Math.hypot(Number(p.getAttribute('cx')) - 230, Number(p.getAttribute('cy')) - 185));
  assert.ok(Math.abs(radii[0] - 124 * .85) < .001);
  assert.ok(Math.abs(radii[1] - 124) < .001);
  assert.ok(Math.abs(radii[2] - 124) < .001);
  assert.equal(actual(career, criteria.metrics[0]), 3.4);
  dom.window.close();
});

test('학점 입력값 0과 미입력, 목표 기준 미등록을 구분한다', () => {
  for (const value of [3.4, 0, null]) {
    const c = structuredClone(career);
    c.entries[0].value = value;
    const noTarget = structuredClone(criteria);
    noTarget.metrics[0].target = null;
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(Radar, { career: c, criteria: noTarget })));
    const cells = dom.window.document.querySelector('tbody tr')!.querySelectorAll('td');
    assert.equal(cells[0].textContent, value === null ? '학생 미입력' : String(value));
    assert.equal(cells[1].textContent, '기준 미등록');
    dom.window.close();
  }
});
