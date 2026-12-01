import { actual, achievement, type Career, type Metric } from './domain';

export function metricStatus(career: Career, metric: Metric) {
  const value = actual(career, metric);
  if (value === null) return '미등록';
  const result = achievement(value, metric.target);
  if (result.percent === null) return '기준 미등록';
  return result.percent > 100 ? '초과 달성' : result.percent === 100 ? '달성' : '미달성';
}

export function metricSummary(careers: Career[], metric: Metric) {
  const values = careers.map(c => actual(c, metric)).filter((v): v is number => v !== null);
  const states = careers.map(c => metricStatus(c, metric));
  return {
    total: careers.length,
    registered: values.length,
    missing: careers.length - values.length,
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    achieved: states.filter(s => s === '달성' || s === '초과 달성').length,
    below: states.filter(s => s === '미달성').length,
    exceeded: states.filter(s => s === '초과 달성').length,
  };
}

// Historical achievement is reconstructed from event dates, never from edit timestamps.
export function careerAt(career: Career, date: string): Career {
  return { ...career, asOf: date, confirmed: [], entries: career.entries.filter(e => e.start <= date).map(e => (
    !e.ongoing && e.end && e.end > date ? { ...e, end: date, ongoing: false } : e
  )) };
}

export function personalCsv(career: Career): string {
  const cell = (v: unknown) => {
    let text = v === null || v === undefined ? '' : String(v);
    if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const header = ['ID', '분류', '제목', '기관', '시작일', '종료일', '진행중', '세부유형', '수치', '만점', '설명'];
  return '\uFEFF' + [header, ...career.entries.map(e => [e.id, e.category, e.title, e.organization, e.start, e.end, e.ongoing, e.subtype, e.value, e.scale, e.description])].map(row => row.map(cell).join(',')).join('\r\n');
}
