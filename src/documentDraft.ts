import { categories, type Category } from "./domain";
import { newCareerRow } from "./editorModel";
import type { BulkRow } from "./bulk";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_TEXT = 100000;
export function documentKind(name: string, size: number) {
  if (size > MAX_DOCUMENT_BYTES)
    throw Error("문서는 10MB 이하로 나누어 주세요.");
  if (!size) throw Error("빈 파일은 읽을 수 없습니다.");
  const kind = name.toLowerCase().split(".").pop();
  if (kind !== "pdf" && kind !== "docx")
    throw Error(
      "텍스트 PDF 또는 Word(.docx)를 선택해 주세요. 옛 .doc 파일은 .docx로 저장해 주세요.",
    );
  return kind;
}
export function checkDocumentText(text: string) {
  if (!text.trim())
    throw Error(
      "읽을 수 있는 텍스트가 없습니다. 스캔 PDF는 지원하지 않습니다. 텍스트를 복사해 붙여넣거나 직접 입력해 주세요.",
    );
  if (text.length > MAX_DOCUMENT_TEXT)
    throw Error("문서 내용은 100,000자 이하로 나누어 주세요.");
  return text.trim();
}
const aliases: Record<string, Category> = {
  어학: "language",
  외국어: "language",
  봉사: "volunteer",
  경력: "career",
  인턴: "career",
  학력사항: "education",
  Education: "education",
  Experience: "career",
  Certifications: "certificate",
  Awards: "award",
  수상: "award",
  교육: "training",
};
function heading(line: string): Category | undefined {
  const label = line
    .replace(/^[#\s•\d.)-]+/, "")
    .replace(/[:：]\s*$/, "")
    .trim();
  return (
    (Object.entries(categories).find(([, c]) => c.label === label)?.[0] as
      | Category
      | undefined) || aliases[label]
  );
}
// Conservative suggestions only: exact dates and labelled scores, never invent dates.
// Keep the complete source block for review, including fields we cannot classify.
export function suggestDocumentRows(
  text: string,
  fallback: Category,
): BulkRow[] {
  checkDocumentText(text);
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const blocks: { category: Category; lines: string[] }[] = [];
  let category = fallback;
  let current: string[] = [];
  const flush = () => {
    if (current.length) blocks.push({ category, lines: current });
    current = [];
  };
  const isExport = lines.some((l) => l.includes("커리어노트 · 커리어 기록"));
  let started = !isExport;
  for (const [index, line] of lines.entries()) {
    if (isExport && line === "취업 역량 비교") break;
    const section = heading(line);
    // The exported document also names categories in its assessment summary.
    // Actual records begin with a category followed by a title | organization.
    if (!started && (!section || !lines[index + 1]?.includes(" | "))) continue;
    if (section) {
      flush();
      category = section;
      started = true;
      continue;
    }
    if (!started) continue;
    if (
      (line.includes(" | ") && current.length) ||
      (current.length && /^(?:[-•]\s)/.test(line))
    )
      flush();
    current.push(line);
  }
  flush();
  // Unknown layouts stay one editable source block, rather than silently losing lines.
  if (blocks.length > 100)
    throw Error(
      "문서 초안은 한 번에 100건까지 가져올 수 있습니다. 문서를 나누어 주세요.",
    );
  return blocks.map((block) => {
    const source = block.lines.join("\n");
    if (source.length > 2000)
      throw Error(
        "구분되지 않은 문단이 2,000자를 넘습니다. 추출된 텍스트에서 항목 사이에 분류 제목이나 “- ”를 넣어 나누어 주세요.",
      );
    const row = newCareerRow(block.category);
    const [title, org = ""] = block.lines[0]
      .replace(/^[-•]\s*/, "")
      .split(" | ");
    const dates = [
      ...source.matchAll(/\b(\d{4})[-./](\d{1,2})[-./](\d{1,2})\b/g),
    ].map((m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
    const subtype =
      source.match(/\b(TOEIC|TOEFL|IELTS|JLPT|HSK)\b/i)?.[0].toUpperCase() ||
      (block.category === "education"
        ? source.match(/고등학교|대학교/)?.[0] || ""
        : "");
    const score = source.match(
      /(?:수치|점수|학점|봉사\s*시간|교육\s*시간)\s*[:：]?\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(4\.5|4\.3|4(?:\.0)?))?/,
    );
    return {
      ...row,
      title: title.slice(0, 100),
      organization: org.slice(0, 100),
      start: dates[0] || "",
      end: categories[block.category].point ? "" : dates[1] || "",
      ongoing:
        !categories[block.category].point &&
        /현재|진행 중|재학 중/.test(source),
      subtype,
      value: score?.[1] || "",
      scale: score?.[2] || "",
      description: source,
    };
  });
}
