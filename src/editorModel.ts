import {
  type Career,
  type Entry,
  type Category,
  categories,
  validateEntry,
} from "./domain";
import { blankBulkRow, hasBulkContent, reviewBulk, type BulkRow } from "./bulk";

export const profileFields = [
  ["name", "이름"],
  ["studentId", "학번"],
  ["department", "학과"],
  ["grade", "학년"],
  ["email", "이메일"],
  ["phone", "연락처"],
] as const;
export const entryToRow = (e: Entry): BulkRow => ({
  ...e,
  value: e.value === null ? "" : String(e.value),
  scale: e.scale === null ? "" : String(e.scale),
});
export const newCareerRow = (category: Category): BulkRow => ({
  ...blankBulkRow(),
  category,
});

export function reviewCareer(
  base: Career,
  profile: Career["profile"],
  rows: BulkRow[],
  confirmed: Category[],
) {
  const errors: Record<string, string> = {};
  const entries: Entry[] = [];
  const candidates = rows.filter(
    (r) => base.entries.some((e) => e.id === r.id) || hasBulkContent(r),
  );
  const ids = new Set<string>();
  const changed = new Set<string>();
  for (const row of candidates) {
    const original = base.entries.find((e) => e.id === row.id);
    if (
      original &&
      JSON.stringify(entryToRow(original)) === JSON.stringify(row) &&
      !ids.has(row.id)
    ) {
      ids.add(row.id);
      entries.push({ ...original });
      continue;
    }
    changed.add(row.id);
    const r = {
      ...row,
      scale: row.category === "education" ? row.scale || "4.5" : row.scale,
    };
    const review = reviewBulk([r], entries);
    if (ids.has(r.id)) errors[r.id] = "중복된 기록 ID입니다. 다시 열어 주세요.";
    else if (review.errors[r.id]) errors[r.id] = review.errors[r.id];
    ids.add(r.id);
    entries.push(...review.entries);
  }
  for (const entry of entries) {
    if (changed.has(entry.id) && !errors[entry.id]) {
      const message = validateEntry(entry, entries);
      if (message) errors[entry.id] = message;
    }
  }
  let error =
    candidates.length > 1000
      ? "전체 기록은 1,000건까지 저장할 수 있습니다."
      : "";
  if (base.entries.some((e) => !ids.has(e.id)))
    error =
      "기존 기록이 누락되어 저장하지 않았습니다. 화면을 다시 열어 주세요.";
  if (profileFields.some(([k]) => profile[k].length > 100))
    error = "기본 정보는 각 항목 100자 이내로 입력해 주세요.";
  if (!profile.name.trim() || !profile.studentId.trim())
    error = "이름과 학번을 입력해 주세요.";
  if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))
    error = "이메일 형식을 확인해 주세요.";
  const career: Career = {
    ...base,
    profile: { ...profile },
    entries: entries.sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id)),
    confirmed: confirmed.filter((c) => Object.hasOwn(categories, c)),
  };
  return {
    career,
    errors,
    error,
    valid: !error && !Object.keys(errors).length,
  };
}
