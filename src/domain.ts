export type Category =
  | "certificate"
  | "language"
  | "volunteer"
  | "overseas"
  | "activity"
  | "career"
  | "education"
  | "award"
  | "training";
export const categories: Record<
  Category,
  { label: string; color: string; point: boolean }
> = {
  certificate: { label: "자격증", color: "#8c6bc2", point: true },
  language: { label: "공인외국어", color: "#d99c39", point: true },
  volunteer: { label: "봉사활동", color: "#36a18f", point: false },
  overseas: { label: "해외 경험", color: "#5c95c6", point: false },
  activity: { label: "학내외 활동", color: "#ed9175", point: false },
  career: { label: "경력 및 인턴", color: "#5080c2", point: false },
  education: { label: "학력", color: "#233f63", point: false },
  award: { label: "공모전 및 수상", color: "#ad728e", point: true },
  training: { label: "기술 및 교육", color: "#728a61", point: false },
};
export const order: Category[] = [
  "certificate",
  "language",
  "volunteer",
  "overseas",
  "activity",
  "career",
  "education",
];
export const laneCategory = (c: Category): Category =>
  c === "award" || c === "training" ? "activity" : c;
export interface Entry {
  id: string;
  category: Category;
  title: string;
  organization: string;
  start: string;
  end: string;
  ongoing: boolean;
  value: number | null;
  scale: number | null;
  subtype: string;
  description: string;
}
export interface Profile {
  name: string;
  studentId: string;
  department: string;
  grade: string;
  email: string;
  phone: string;
}
export interface Career {
  asOf?: string;
  profile: Profile;
  entries: Entry[];
  confirmed: Category[];
}
export interface Metric {
  id: string;
  name: string;
  source: Category;
  aggregation: "count" | "sum" | "max" | "average" | "months";
  unit: string;
  target: number | null;
  accepted: number | null;
  subtype: string;
}
export interface Criteria {
  version: string;
  scope: { grade: string | null; airline: string | null };
  metrics: Metric[];
}
export interface Submission {
  ownerId?: string;
  id: string;
  requestId: string;
  studentId: string;
  semester: string;
  submittedAt: string;
  consentAt: string;
  career: Career;
  criteria: Criteria;
}
export interface AppState {
  savedAt?: string;
  schema: 1;
  career: Career;
  criteria: Criteria;
  submissions: Submission[];
  revision: number;
}
export const defaultMetrics: Metric[] = [
  {
    id: "gpa",
    name: "평균 학점",
    source: "education",
    aggregation: "average",
    unit: "점 / 4.5",
    target: 4,
    accepted: null,
    subtype: "대학교",
  },
  {
    id: "language",
    name: "공인외국어",
    source: "language",
    aggregation: "max",
    unit: "점 · TOEIC",
    target: 850,
    accepted: null,
    subtype: "TOEIC",
  },
  {
    id: "certificate",
    name: "자격증",
    source: "certificate",
    aggregation: "count",
    unit: "개",
    target: 3,
    accepted: null,
    subtype: "",
  },
  {
    id: "activity",
    name: "학내외 활동",
    source: "activity",
    aggregation: "count",
    unit: "건",
    target: 5,
    accepted: null,
    subtype: "",
  },
  {
    id: "overseas",
    name: "해외 경험",
    source: "overseas",
    aggregation: "months",
    unit: "개월",
    target: 6,
    accepted: null,
    subtype: "",
  },
  {
    id: "volunteer",
    name: "봉사활동",
    source: "volunteer",
    aggregation: "sum",
    unit: "시간",
    target: 80,
    accepted: null,
    subtype: "",
  },
];
export function dateMs(date: string) {
  return Date.parse(date + "T00:00:00Z");
}
export function validDate(date: string) {
  const n = dateMs(date);
  return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === date;
}
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function validateEntry(e: Entry, existing: Entry[]): string | null {
  if (!e.title.trim()) return "활동명을 입력해 주세요.";
  if (!validDate(e.start)) return "올바른 시작일 또는 취득일을 입력해 주세요.";
  if (
    !categories[e.category].point &&
    !e.ongoing &&
    (!validDate(e.end) || e.end < e.start)
  )
    return "종료일은 시작일과 같거나 이후여야 합니다.";
  if (e.ongoing && e.start > today())
    return "진행 중인 활동의 시작일은 오늘 이후일 수 없습니다.";
  if (e.value !== null && (!Number.isFinite(e.value) || e.value < 0))
    return "수치는 0 이상의 숫자로 입력해 주세요.";
  if (
    e.category === "education" &&
    e.value !== null &&
    (!e.scale || e.value > e.scale)
  )
    return "학점은 선택한 만점 이하여야 합니다.";
  if (
    e.category === "language" &&
    e.subtype === "TOEIC" &&
    e.value !== null &&
    e.value > 990
  )
    return "TOEIC 점수는 990점 이하여야 합니다.";
  if (
    existing.some(
      (x) =>
        x.id !== e.id &&
        x.category === e.category &&
        x.title.trim().toLocaleLowerCase() ===
          e.title.trim().toLocaleLowerCase() &&
        x.start === e.start &&
        x.organization.trim() === e.organization.trim(),
    )
  )
    return "같은 날짜와 기관의 동일한 활동이 이미 등록되어 있습니다.";
  return null;
}
export function actual(
  career: Career,
  m: Metric,
  asOf = career.asOf || today(),
): number {
  const rows = career.entries.filter(
    (e) => e.category === m.source && (!m.subtype || e.subtype === m.subtype),
  );
  if (!rows.length) return 0;
  if (m.aggregation === "count") return rows.length;
  if (m.aggregation === "months") {
    // Union of inclusive day intervals: overlapping stays are not counted twice.
    const ranges = rows
      .map((e) => [
        dateMs(e.start),
        dateMs(e.ongoing ? asOf : e.end) + 86400000,
      ])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    let total = 0,
      end = 0;
    for (const [a, b] of ranges) {
      total += Math.max(0, b - Math.max(a, end));
      end = Math.max(end, b);
    }
    return Math.round((total / 86400000 / (365.25 / 12)) * 10) / 10;
  }
  const values = rows
    .map((e) =>
      m.id === "gpa" ? ((e.value ?? 0) * 4.5) / (e.scale || 4.5) : (e.value ?? 0),
    );
  if (!values.length) return 0;
  if (m.aggregation === "max") return Math.max(...values);
  const sum = values.reduce((a, b) => a + b, 0);
  return (
    Math.round(
      (m.aggregation === "average" ? sum / values.length : sum) * 100,
    ) / 100
  );
}
export function achievement(
  value: number | null,
  target: number | null,
): { percent: number | null; status: string } {
  if (target === null) return { percent: null, status: "기준 미등록" };
  if (target === 0) return { percent: null, status: "기준 0 · 계산 불가" };
  return {
    percent: Math.round(((value ?? 0) / target) * 1000) / 10,
    status: "계산 완료",
  };
}
export function submit(
  state: AppState,
  semester: string,
  consent: boolean,
  requestId: string,
  now = new Date().toISOString(),
): AppState {
  if (!consent) throw Error("전체 이력 공개에 동의해 주세요.");
  if (!/^20\d{2}-[12]$/.test(semester)) throw Error("학기를 선택해 주세요.");
  if (
    !state.career.profile.name.trim() ||
    !state.career.profile.studentId.trim()
  )
    throw Error("이름과 학번을 먼저 입력해 주세요.");
  if (state.submissions.some((s) => s.requestId === requestId)) return state;
  const snap: Submission = {
    id: crypto.randomUUID(),
    requestId,
    semester,
    studentId: state.career.profile.studentId,
    submittedAt: now,
    consentAt: now,
    career: { ...structuredClone(state.career), asOf: today(new Date(now)) },
    criteria: structuredClone(state.criteria),
  };
  return {
    ...state,
    submissions: [snap, ...state.submissions],
    revision: state.revision + 1,
  };
}
export function timelineLayout(entries: Entry[], asOf = today()) {
  const now = dateMs(asOf);
  const dates = entries
    .flatMap((e) => [
      dateMs(e.start),
      categories[e.category].point
        ? dateMs(e.start)
        : dateMs(e.ongoing ? asOf : e.end),
    ])
    .filter(Number.isFinite);
  const startYear = new Date(Math.min(now, ...dates)).getUTCFullYear();
  const endYear = new Date(Math.max(now, ...dates)).getUTCFullYear() + 1;
  const min = dateMs(`${startYear}-01-01`),
    max = dateMs(`${endYear}-01-01`);
  const pos = (date: string) => ((dateMs(date) - min) / (max - min)) * 100;
  return {
    startYear,
    endYear,
    pos,
    rows: order.map((cat, index) => ({
      cat,
      height: 8 + index * 3,
      entries: entries
        .filter((e) => laneCategory(e.category) === cat)
        .sort((a, b) => a.start.localeCompare(b.start)),
    })),
  };
}
// Legacy nulls remain in archived snapshots; numeric presentation uses the current zero policy.
export const entryValue = (e: Entry): number | null =>
  ["education", "language", "volunteer", "training"].includes(e.category) &&
  !(e.category === "education" && e.subtype === "고등학교") ? (e.value ?? 0) : e.value;
export const format = (n: number | null) =>
  n === null
    ? "0"
    : new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 }).format(n);
