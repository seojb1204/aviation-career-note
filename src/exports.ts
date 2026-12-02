import { entryValue } from "./domain";
import {
  actual,
  achievement,
  categories,
  format,
  type Career,
  type Criteria,
  type Submission,
} from "./domain";
export async function createWord(career: Career, criteria: Criteria) {
  const {
    Document,
    Paragraph,
    TextRun,
    Packer,
    Table,
    TableRow,
    TableCell,
    WidthType,
  } = await import("docx");
  const paragraph = (text: string, bold = false) => new Paragraph({
    children: [new TextRun({ text, font: "맑은 고딕", size: 18, bold, color: bold ? "263649" : "526375" })],
    spacing: { after: 80 },
  });
  const table = (rows: string[][]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: rows.map(
        (row) =>
          new TableRow({
            children: row.map(
              (text) => new TableCell({ children: text.split("\n").map(line => paragraph(line)) }),
            ),
          }),
      ),
    });
  const asOf = career.asOf || new Date().toISOString().slice(0, 10);
  const highSchool = (e: Career['entries'][number]) => e.category === "education" && e.subtype === "고등학교";
  const selected = career.entries.filter(e => !highSchool(e));
  const groupKeys = Object.keys(categories).filter(key => selected.some(e => e.category === key));
  const groupText = (key: string) => {
    const entries = selected.filter(e => e.category === key);
    return `${categories[key as keyof typeof categories].label}\n${entries.map(e => `${e.title} | ${e.organization}\n${e.start}${categories[e.category].point ? "" : ` ~ ${e.ongoing ? asOf : e.end}`} ${entryValue(e) === null ? "" : `· 수치 ${entryValue(e)}${e.scale ? ` / ${e.scale}` : ""}`} ${e.subtype}`).join("\n")}`;
  };
  const cardRows: string[][] = [];
  for (let index = 0; index < groupKeys.length; index += 2) cardRows.push([groupText(groupKeys[index]), groupKeys[index + 1] ? groupText(groupKeys[index + 1]) : ""]);
  const older = career.entries.filter(highSchool).map(e => `${e.title} | ${e.organization}\n${e.start} ~ ${e.end} ${e.subtype}`).join("\n");
  const flow = [...career.entries].sort((a,b) => a.start.localeCompare(b.start)).slice(-9).map(e => `${e.start}${categories[e.category].point ? "" : `~${e.ongoing ? "현재" : e.end}`}   ${e.title}`);
  return Packer.toBlob(
    new Document({
      sections: [
        {
          properties: {
            page: { margin: { top: 680, bottom: 680, left: 720, right: 720 } },
          },
          children: [
            paragraph(`커리어노트 · 커리어 기록 · 커리어 요약                     ${asOf}`, true),
            paragraph(
              `${career.profile.name || "이름 미입력"}   |   ${career.profile.studentId || "학번 미입력"}   |   ${career.profile.department}   |   ${career.profile.grade}학년`, true,
            ),
            paragraph(`${career.profile.email} ${career.profile.phone}`),
            paragraph("커리어 흐름", true),
            table(flow.length ? flow.map(text => [text]) : [["기록 없음"]]),
            paragraph("고등학교 등 이전 학력 구간은 요약해서 표시합니다. 실제 날짜는 유지됩니다."),
            paragraph("분야별 기록", true),
            ...(cardRows.length ? [table(cardRows)] : [paragraph("아직 기록이 없습니다.")]),
            ...(older ? [paragraph("학력"), paragraph(older)] : []),
            new Paragraph({ text: "취업 역량 비교", pageBreakBefore: true, spacing: { after: 200 } }),
            paragraph(`${career.profile.name || "이름 미입력"} · ${career.profile.studentId || "학번 미입력"}`),
            table([
              ["평가 항목", "내 수치", "목표치", "달성률"],
              ...criteria.metrics.map(m => {
                const result = achievement(actual(career, m), m.target);
                return [m.name, `${format(actual(career, m))} ${m.unit}`, m.target === null ? "미등록" : `${format(m.target)} ${m.unit}`, result.percent === null ? result.status : `${format(result.percent)}%`];
              }),
            ]),
            paragraph("달성률은 목표 대비 비율이며 합격 확률이 아닙니다."),
          ],
        },
      ],
    }),
  );
}
export async function createExcel(
  items: {
    career: Career;
    criteria: Criteria;
    semester?: string;
    submittedAt?: string;
    id?: string;
    currentOwnerId?: string;
    updatedAt?: string;
  }[],
) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = "커리어노트";
  const sheet = (name: string, headers: string[]) => {
    const s = book.addWorksheet(name);
    s.addRow(headers);
    s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    s.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF233F63" },
    };
    s.views = [{ state: "frozen", ySplit: 1 }];
    s.columns = headers.map(() => ({ width: 24 }));
    return s;
  };
  const metricKey = (m: Criteria['metrics'][number]) => JSON.stringify([m.id,m.name,m.source,m.aggregation,m.subtype,m.unit]);
  const summaryMetrics = [...new Map(items.flatMap(item=>item.criteria.metrics.map(m=>[metricKey(m),m] as const))).values()];
  const summary = sheet('학생별 요약', ['이름','학번','학과','학년','이메일','전화','마지막 저장 / 제출','자료 구분',
    ...summaryMetrics.map(m=>`${m.name} (${m.unit})`),
    ...Object.values(categories).map(c=>c.label),'자료 ID']);
  summary.views = [{state:'frozen',xSplit:2,ySplit:1}];
  summary.columns.forEach((column,i)=>column.width=i<4?14:i<8?24:22);
  const profiles = sheet("기본 정보", [
    "제출 ID",
    "이름",
    "학번",
    "학과",
    "학년",
    "이메일",
    "전화",
    "학기",
    "제출 시각",
    "자료 구분",
    "마지막 저장 시각",
  ]);
  const entries = sheet("전체 활동", [
    "제출 ID",
    "학번",
    "분류",
    "활동명",
    "기관",
    "시작 또는 취득일",
    "종료일",
    "진행 중",
    "수치",
    "만점",
    "세부 구분",
    "상세 내용",
  ]);
  const metrics = sheet("역량 현황", [
    "제출 ID",
    "학번",
    "학기",
    "기준 버전",
    "항목",
    "출처",
    "집계",
    "단위",
    "실제 수치",
    "목표치",
    "목표 달성률 %",
    "상태",
  ]);
  for (const item of items) {
    const { career: c, criteria: k } = item;
    const id = item.id || item.currentOwnerId || "개인 작성본";
    summary.addRow([c.profile.name,c.profile.studentId,c.profile.department,c.profile.grade,c.profile.email,c.profile.phone,
      item.updatedAt || item.submittedAt || '',item.id?'과거 제출본':item.currentOwnerId?'최신 저장 기록':'개인 작성본',
      ...summaryMetrics.map(m=>k.metrics.some(own=>metricKey(own)===metricKey(m))?actual(c,m):null),
      ...Object.keys(categories).map(category=>c.entries.filter(e=>e.category===category).map(e=>
        `${e.title}${e.organization&&e.organization!==e.title?' · '+e.organization:''} (${e.start}${categories[e.category].point?'':'~'+(e.ongoing?'현재':e.end)})${entryValue(e)!==null?' · '+format(entryValue(e)):''}`
      ).join(' | ')), id]);
    profiles.addRow([
      id,
      c.profile.name,
      c.profile.studentId,
      c.profile.department,
      c.profile.grade,
      c.profile.email,
      c.profile.phone,
      item.semester || "",
      item.submittedAt || "",
      item.id
        ? "제출본"
        : item.currentOwnerId
          ? "최신 저장 기록"
          : "개인 작성본",
      item.updatedAt || "",
    ]);
    for (const e of c.entries)
      entries.addRow([
        id,
        c.profile.studentId,
        categories[e.category].label,
        e.title,
        e.organization,
        e.start,
        e.end,
        e.ongoing ? "예" : "아니오",
        entryValue(e),
        e.scale,
        e.subtype,
        e.description,
      ]);
    for (const m of k.metrics) {
      const v = actual(c, m),
        a = achievement(v, m.target);
      metrics.addRow([
        id,
        c.profile.studentId,
        item.semester || "",
        k.version,
        m.name,
        categories[m.source].label,
        m.aggregation,
        m.unit,
        v,
        m.target,
        a.percent,
        a.status,
      ]);
    }
  }
  for (const s of book.worksheets) {
    s.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: s.columnCount },
    };
    s.eachRow((r) => (r.alignment = { vertical: "top", wrapText: true }));
  }
  summary.eachRow(r=>{r.alignment={vertical:'middle',wrapText:false};r.height=24;});
  return new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export async function createStaffExcel(items: { career: Career; criteria: Criteria; currentOwnerId?: string; updatedAt?: string; id?: string; semester?: string; submittedAt?: string }[], snapshots = false) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = "커리어노트";
  const metricKey = (m: Criteria['metrics'][number]) => JSON.stringify([m.id, m.name, m.source, m.aggregation, m.subtype, m.unit]);
  const metrics = [...new Map(items.flatMap(item => item.criteria.metrics.map(m => [metricKey(m), m] as const))).values()];
  const categoryKeys = Object.keys(categories) as (keyof typeof categories)[];
  const addSheet = (name: string, headers: string[]) => {
    const sheet = book.addWorksheet(name);
    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF233F63" } };
    sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
    sheet.columns = headers.map((_, index) => ({ width: index < 2 ? 17 : 23 }));
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return sheet;
  };
  const snapshotHeaders = snapshots ? ["학기", "제출 ID", "평가 기준 버전"] : [];
  const summary = addSheet("학생별 요약", ["이름", "학번", "학과", "학년", snapshots ? "제출 시각" : "마지막 저장", ...metrics.map(m => `${m.name} (${m.unit})`), ...categoryKeys.map(key => `${categories[key].label} (건)`), ...snapshotHeaders]);
  const detail = addSheet("기록 상세", ["이름", "학번", "학과", "분야", "기록명", "기관", "시작·취득일", "종료일", "진행 중", "수치", "만점", "세부 구분", "상세 내용", ...snapshotHeaders, ...(snapshots ? ["제출 시각"] : [])]);
  for (const { career, criteria, updatedAt, id, semester, submittedAt } of items) {
    const { profile, entries } = career;
    const snapshotValues = snapshots ? [semester || "", id || "", criteria.version] : [];
    summary.addRow([profile.name, profile.studentId, profile.department, profile.grade, snapshots ? submittedAt : updatedAt,
      ...metrics.map(m => criteria.metrics.some(own => metricKey(own) === metricKey(m)) ? actual(career, m) : null),
      ...categoryKeys.map(key => entries.filter(e => e.category === key).length), ...snapshotValues]);
    for (const entry of entries) detail.addRow([profile.name, profile.studentId, profile.department, categories[entry.category].label,
      entry.title, entry.organization, entry.start, entry.end, entry.ongoing ? "예" : "아니오", entryValue(entry), entry.scale, entry.subtype, entry.description, ...snapshotValues, ...(snapshots ? [submittedAt || ""] : [])]);
  }
  summary.eachRow(row => { row.alignment = { vertical: "middle", wrapText: false }; row.height = 24; });
  detail.eachRow(row => { row.alignment = { vertical: "top", wrapText: true }; });
  return new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const exportSnapshots = (snapshots: Submission[]) =>
  createStaffExcel(snapshots, true);

export function excelFilename(label: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${label}_${part("year")}-${part("month")}-${part("day")}.xlsx`;
}
