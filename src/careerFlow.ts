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
export function careerFlow(entries: Entry[], asOf: string, width = 800) {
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
  const normalized = (date: string) => (dateTime(date) - min) / (max - min);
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
  const baseline = Math.max(100, rowOffset * 56 + 24),
    maxScale = Math.min(64, Math.max(4, (max - min) / DAY / 7));
  return {
    items,
    width,
    plotWidth,
    baseline,
    height: baseline + 44,
    min,
    max,
    pos,
    maxScale,
    invalidCount: entries.length - valid.length,
  };
}
