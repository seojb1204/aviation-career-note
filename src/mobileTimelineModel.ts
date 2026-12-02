import { categories, type Category, type Entry } from "./domain";
import { dateTime, endDate, DAY } from "./careerFlow";

export const mobileGroups = [
  { id: "education", label: "학력", color: "#9bb9df" },
  { id: "career", label: "경력", color: "#74c49a" },
  { id: "activity", label: "활동", color: "#ed9d90" },
  { id: "volunteer", label: "봉사", color: "#83ade0" },
  { id: "certificate", label: "자격", color: "#b29add" },
  { id: "award", label: "성과", color: "#d6b178" },
] as const;
export const mobileGroup = (category: Category) =>
  category === "language"
    ? "certificate"
    : category === "overseas" || category === "training"
      ? "activity"
      : category;
export function monthCoordinate(time: number) {
  const d = new Date(time),
    y = d.getUTCFullYear(),
    m = d.getUTCMonth();
  return (
    y * 12 +
    m +
    (time - Date.UTC(y, m, 1)) / (Date.UTC(y, m + 1, 1) - Date.UTC(y, m, 1))
  );
}
export function monthTime(month: number) {
  const whole = Math.floor(month),
    y = Math.floor(whole / 12),
    m = whole - y * 12;
  return (
    Date.UTC(y, m, 1) +
    (month - whole) * (Date.UTC(y, m + 1, 1) - Date.UTC(y, m, 1))
  );
}
export type MobileView = { position: number; span: number };
export function mobileBounds(
  view: MobileView,
  min: number,
  max: number,
): MobileView {
  const total = max - min,
    span = Math.max(Math.min(5, total), Math.min(24, total, view.span));
  return { span, position: Math.max(min, Math.min(max - span, view.position)) };
}
export function mobileZoom(
  view: MobileView,
  ratio: number,
  anchor: number,
  next: number,
  min: number,
  max: number,
) {
  const span = mobileBounds(
    { position: view.position, span: view.span / ratio },
    min,
    max,
  ).span;
  return mobileBounds(
    { span, position: view.position + anchor * view.span - next * span },
    min,
    max,
  );
}
export function mobileTimeline(entries: Entry[], asOf: string) {
  const valid = entries.filter(
    (e) =>
      Number.isFinite(dateTime(e.start)) &&
      Number.isFinite(dateTime(endDate(e, asOf))) &&
      dateTime(endDate(e, asOf)) >= dateTime(e.start),
  );
  const previous = valid.filter(
    (e) => e.category === "education" && e.subtype === "고등학교",
  );
  const records = valid
    .filter((e) => !previous.includes(e))
    .map((entry) => ({
      entry,
      group: mobileGroup(entry.category),
      from: monthCoordinate(dateTime(entry.start)),
      to: monthCoordinate(dateTime(endDate(entry, asOf)) + DAY),
      point: categories[entry.category].point,
    }));
  const now = monthCoordinate(dateTime(asOf));
  const min = records.length
    ? Math.floor(Math.min(...records.map((r) => r.from)))
    : Math.floor(now);
  const max = records.length
    ? Math.max(min + 1, Math.ceil(Math.max(...records.map((r) => r.to))))
    : min + 12;
  const initial = mobileBounds(
    { position: Math.min(max, Math.floor(now) + 1) - 12, span: 12 },
    min,
    max,
  );
  return {
    records,
    previous,
    min,
    max,
    initial,
    invalidCount: entries.length - valid.length,
  };
}
export type MobileRecord = ReturnType<typeof mobileTimeline>["records"][number];
export function mobileLanes(
  records: MobileRecord[],
  view: MobileView,
  width: number,
) {
  const ends: number[] = [];
  return [...records]
    .sort((a, b) => a.from - b.from || a.entry.id.localeCompare(b.entry.id))
    .map((record) => {
      const left = Math.max(
        0,
        ((record.from - view.position) / view.span) * width,
      );
      const right = Math.min(
        width,
        (((record.point ? record.from : record.to) - view.position) /
          view.span) *
          width,
      );
      const hitLeft = Math.max(
          0,
          Math.min(width - 44, (left + right) / 2 - 22),
        ),
        hitRight = Math.max(right, hitLeft + 44);
      let lane = ends.findIndex((end) => end + 4 <= Math.min(left, hitLeft));
      if (lane < 0) lane = ends.length;
      ends[lane] = hitRight;
      return { ...record, lane };
    });
}
