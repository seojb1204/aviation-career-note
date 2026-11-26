import { categories, validateEntry, type Entry, type AppState } from "./domain";

export const BULK_LIMIT = 100;
export const pasteColumns = [
  "종류",
  "활동명",
  "기관",
  "시작일",
  "종료일",
  "점수·시간",
  "세부종류",
  "학점만점",
  "상세내용",
];
export interface BulkRow {
  id: string;
  category: string;
  title: string;
  organization: string;
  start: string;
  end: string;
  ongoing: boolean;
  value: string;
  subtype: string;
  scale: string;
  description: string;
}
export const blankBulkRow = (): BulkRow => ({
  id: crypto.randomUUID(),
  category: "activity",
  title: "",
  organization: "",
  start: "",
  end: "",
  ongoing: false,
  value: "",
  subtype: "",
  scale: "",
  description: "",
});
export const hasBulkContent = (r: BulkRow) =>
  Boolean(
    r.title ||
      r.organization ||
      r.start ||
      r.end ||
      r.ongoing ||
      r.value ||
      r.subtype ||
      r.scale ||
      r.description,
  );

// Excel/Sheets clipboard TSV, including quoted cells containing tabs/newlines.
export function parseClipboard(text: string): BulkRow[] {
  if (text.length > 300000)
    throw Error("붙여넣기는 300,000자 이하로 나누어 주세요.");
  const grid: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    ended = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        ended = true;
      } else cell += c;
    } else if (c === "\t" || c === "\n") {
      row.push(cell);
      cell = "";
      ended = false;
      if (c === "\n") {
        grid.push(row);
        row = [];
      }
    } else if (c === '"' && !cell && !ended) quoted = true;
    else {
      if (ended)
        throw Error("따옴표가 닫힌 뒤에는 탭 또는 줄바꿈이 필요합니다.");
      cell += c;
    }
  }
  if (quoted)
    throw Error("닫히지 않은 따옴표가 있습니다. 표를 다시 복사해 주세요.");
  row.push(cell);
  grid.push(row);
  let rows = grid.filter((r) => r.some((c) => c.trim()));
  if (rows[0]?.[0].trim() === "종류" && rows[0]?.[1].trim() === "활동명") {
    const header = rows.shift()!;
    if (header.some((c, i) => c.trim() !== pasteColumns[i]))
      throw Error("열 순서가 다릅니다. 아래 양식의 열 순서로 복사해 주세요.");
  }
  if (!rows.length) throw Error("붙여넣을 기록이 없습니다.");
  if (rows.length > BULK_LIMIT)
    throw Error(`한 번에 ${BULK_LIMIT}건까지 붙여넣을 수 있습니다.`);
  return rows.map((cells, index) => {
    if (cells.length < 4 || cells.length > pasteColumns.length)
      throw Error(
        `${index + 1}행의 열 수를 확인해 주세요. 종류·활동명·기관·시작일을 포함해 4~9개 열이 필요합니다.`,
      );
    const [
      label,
      title,
      organization,
      start,
      end = "",
      value = "",
      subtype = "",
      scale = "",
      description = "",
    ] = cells.map((c) => c.trim());
    const category =
      Object.entries(categories).find(
        ([key, c]) => key === label || c.label === label,
      )?.[0] || label;
    return {
      ...blankBulkRow(),
      category,
      title,
      organization,
      start,
      end: /^(진행중|진행 중)$/.test(end) ? "" : end,
      ongoing: /^(진행중|진행 중)$/.test(end),
      value,
      subtype,
      scale,
      description,
    };
  });
}
export function reviewBulk(rows: BulkRow[], existing: Entry[]) {
  const candidates = rows.filter(hasBulkContent);
  const errors: Record<string, string> = {};
  const entries: Entry[] = [];
  for (const r of candidates) {
    const category = r.category as Entry["category"];
    if (!Object.hasOwn(categories, category)) {
      errors[r.id] = "활동 종류를 선택해 주세요.";
      continue;
    }
    const point = categories[category].point;
    const numeric = ["education", "language", "volunteer", "training"].includes(
      category,
    );
    const e: Entry = {
      ...r,
      category,
      title: r.title.trim(),
      organization: r.organization.trim(),
      description: r.description.trim(),
      subtype: r.subtype.trim(),
      end: point || r.ongoing ? "" : r.end,
      ongoing: !point && r.ongoing,
      value: numeric && r.value.trim() ? Number(r.value) : null,
      scale:
        category === "education" && r.scale.trim() ? Number(r.scale) : null,
    };
    let error = "";
    if (
      [r.title, r.organization, r.subtype].some((s) => s.length > 100) ||
      r.description.length > 2000
    )
      error =
        "활동명·기관·세부종류는 100자, 상세내용은 2,000자 이내로 입력해 주세요.";
    else if ([...existing, ...entries].some((x) => x.id === e.id))
      error = "이미 저장되었거나 중복된 기록입니다. 새로고침 후 확인해 주세요.";
    else if (["education", "language"].includes(category) && !e.subtype)
      error = "학력 구분 또는 시험 종류를 선택해 주세요.";
    else if (
      category === "education" &&
      e.scale !== null &&
      ![4, 4.3, 4.5].includes(e.scale)
    )
      error = "학점 만점은 4.0, 4.3, 4.5 중 선택해 주세요.";
    else error = validateEntry(e, [...existing, ...entries]) || "";
    if (error) errors[r.id] = error;
    entries.push(e);
  }
  let globalError = "";
  if (!candidates.length)
    globalError = "입력한 기록이 없습니다. 활동명부터 입력해 주세요.";
  else if (candidates.length > BULK_LIMIT)
    globalError = `한 번에 ${BULK_LIMIT}건까지 저장할 수 있습니다.`;
  else if (existing.length + candidates.length > 1000)
    globalError = "전체 기록은 1,000건까지 저장할 수 있습니다.";
  return {
    entries,
    errors,
    globalError,
    valid: !globalError && Object.keys(errors).length === 0,
  };
}
export function appendBulk(state: AppState, rows: BulkRow[]): AppState {
  const review = reviewBulk(rows, state.career.entries);
  if (!review.valid)
    throw Error(review.globalError || "확인이 필요한 기록을 수정해 주세요.");
  // Existing IDs and contents are untouched; one revision-guarded write saves the batch.
  if (
    new Set([...state.career.entries, ...review.entries].map((e) => e.id))
      .size !==
    state.career.entries.length + review.entries.length
  )
    throw Error(
      "이미 저장된 기록이 포함되어 있습니다. 새로고침 후 확인해 주세요.",
    );
  return {
    ...state,
    career: {
      ...state.career,
      entries: [...state.career.entries, ...review.entries],
    },
  };
}
