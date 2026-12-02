import { categories, type Entry } from "./domain";
export const DAY = 86400000,
  FLOW_MARGIN = 26;
export const flowColors = {
  education: "#347ed0",
  career: "#258253",
  activity: "#8450b8",
  point: "#c47712",
};
export type FlowGroup = keyof typeof flowColors;
export const flowGroup = (e: Entry): FlowGroup =>
  categories[e.category].point
    ? "point"
    : e.category === "education"
      ? "education"
      : e.category === "career"
        ? "career"
        : "activity";
export const dateTime = (date: string) => {
  const t = Date.parse(date + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(t) &&
    new Date(t).toISOString().slice(0, 10) === date
    ? t
    : NaN;
};
export const endDate = (e: Entry, asOf: string) =>
  categories[e.category].point ? e.start : e.ongoing ? asOf : e.end || e.start;
export type FlowView = { scale: number; offset: number };
export const fitView: FlowView = { scale: 1, offset: 0 };
export function boundView(
  scale: number,
  offset: number,
  maxScale: number,
): FlowView {
  scale = Math.max(1, Math.min(maxScale, scale));
  return { scale, offset: Math.max(0, Math.min(1 - 1 / scale, offset)) };
}
export function zoomView(
  view: FlowView,
  scale: number,
  anchorPx: number,
  nextPx: number,
  plotWidth: number,
  maxScale: number,
): FlowView {
  scale = Math.max(1, Math.min(maxScale, scale));
  const anchor = view.offset + anchorPx / (plotWidth * view.scale);
  return boundView(scale, anchor - nextPx / (plotWidth * scale), maxScale);
}
export function careerFlow(entries: Entry[], asOf: string, width = 800, compactSchool = false, educationBackground = false) {
  width = Math.max(120, width);
  const plotWidth = width - FLOW_MARGIN * 2;
  const valid = entries.filter(
    (e) =>
      Number.isFinite(dateTime(e.start)) &&
      Number.isFinite(dateTime(endDate(e, asOf))) &&
      dateTime(endDate(e, asOf)) >= dateTime(e.start),
  );
  const fallback = Number.isFinite(dateTime(asOf))
    ? dateTime(asOf)
    : dateTime("2026-01-01");
  const start = valid.length
    ? Math.min(...valid.map((e) => dateTime(e.start)))
    : fallback;
  const finish = valid.length
    ? Math.max(...valid.map((e) => dateTime(endDate(e, asOf))))
    : fallback;
  const span = Math.max(DAY, finish - start),
    pad = Math.max(DAY * 15, span * 0.025);
  const min = start - pad,
    max = finish + pad;
  const schools = valid.filter(e => e.category === "education" && e.subtype === "고등학교");
  const later = valid.filter(e => !schools.includes(e));
  const boundary = later.length ? Math.min(...later.map(e => dateTime(e.start))) : min;
  const compress = compactSchool && schools.length > 0 && later.length > 0 &&
    schools.every(e => dateTime(endDate(e, asOf)) <= boundary) &&
    (boundary - min) / (max - min) > 0.18;
  const early = boundary - min, recent = max - boundary;
  const factor = compress ? (0.18 * recent) / (0.82 * early) : 1;
  const mappedSpan = compress ? early * factor + recent : max - min;
  const normalizeTime = (time: number) => compress
    ? (time <= boundary ? (time - min) * factor : early * factor + time - boundary) / mappedSpan
    : (time - min) / mappedSpan;
  const timeAt = (position: number) => {
    const value = position * mappedSpan;
    return compress ? (value <= early * factor ? min + value / factor : boundary + value - early * factor) : min + value;
  };
  const normalized = (date: string) => normalizeTime(dateTime(date));
  const pos = (date: string) => FLOW_MARGIN + normalized(date) * plotWidth;
  let rowOffset = 0;
  const items: {
    entry: Entry;
    group: FlowGroup;
    row: number;
    from: number;
    to: number;
    hitFrom: number;
    hitTo: number;
  }[] = [];
  for (const group of [
    "education",
    "career",
    "activity",
    "point",
  ] as FlowGroup[]) {
    const rowEnds: number[] = [];
    const sorted = valid
      .filter((e) => flowGroup(e) === group)
      .sort(
        (a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id),
      );
    for (const entry of sorted) {
      const from = normalized(entry.start),
        to = normalized(endDate(entry, asOf));
      const center = ((from + to) / 2) * plotWidth;
      const hitWidth = Math.max(44, (to - from) * plotWidth),
        hitFrom = center - hitWidth / 2,
        hitTo = center + hitWidth / 2;
      let row = rowEnds.findIndex((end) => end + 10 <= hitFrom);
      if (row < 0) row = rowEnds.length;
      rowEnds[row] = hitTo;
      items.push({
        entry,
        group,
        row: rowOffset + row,
        from,
        to,
        hitFrom,
        hitTo,
      });
    }
    rowOffset += rowEnds.length;
  }
  const education = educationBackground ? items.filter(i => i.group === "education") : [];
  const visibleItems = educationBackground ? items.filter(i => i.group !== "education").map(i => ({
    ...i, row: i.row - (education.length ? Math.max(...education.map(edu => edu.row)) + 1 : 0),
  })) : items;
  const educationRows = education.length ? Math.max(...education.map(i => i.row)) + 1 : 0;
  const baseline = Math.max(100, (rowOffset - educationRows) * 56 + (educationRows ? 36 + educationRows * 24 : 24)),
    maxScale = Math.min(64, Math.max(4, (max - min) / DAY / 7));
  return {
    items: visibleItems,
    education,
    width,
    plotWidth,
    baseline,
    height: baseline + 44,
    min,
    max,
    pos,
    normalizeTime,
    timeAt,
    compressionBoundary: compress ? normalizeTime(boundary) : null,
    maxScale,
    invalidCount: entries.length - valid.length,
  };
}
