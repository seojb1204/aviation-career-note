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

test('학점 미입력은 0으로 표시하고 목표 기준 미등록은 유지한다', () => {
  for (const value of [3.4, 0, null]) {
    const c = structuredClone(career);
    c.entries[0].value = value;
    const noTarget = structuredClone(criteria);
    noTarget.metrics[0].target = null;
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(Radar, { career: c, criteria: noTarget })));
    const cells = dom.window.document.querySelector('tbody tr')!.querySelectorAll('td');
    assert.equal(cells[0].textContent, String(value ?? 0));
    assert.equal(cells[1].textContent, '기준 미등록');
    dom.window.close();
  }
});

test('0개, 1개, 2개 입력에도 모든 6축을 유지하고 0으로 연결한다', () => {
  for (const count of [0, 1, 2]) {
    const c = structuredClone(career);
    c.entries = count ? [...c.entries] : [];
    if (count === 2) c.entries.push({...career.entries[0], id:'toeic', category:'language', subtype:'TOEIC', value:800});
    const k = {...criteria, metrics: defaultMetrics};
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(Radar, {career:c, criteria:k})));
    const area = dom.window.document.querySelector('[data-testid="student-radar-area"]');
    assert.ok(area);
    assert.equal(area.getAttribute('points')!.split(' ').length, 6);
    assert.equal(dom.window.document.querySelectorAll('circle').length, 6);
    assert.doesNotMatch(dom.window.document.body.textContent!, /학생 미입력|NaN/);
    assert.equal(c.entries.length, count);
    dom.window.close();
  }
});
