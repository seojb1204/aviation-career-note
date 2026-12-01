import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/seed";
import { entryToRow, newCareerRow, reviewCareer } from "../src/editorModel";
import { documentKind, suggestDocumentRows } from "../src/documentDraft";
import { readDocument } from "../src/readDocument";
import { extractPdfText } from "../src/pdfText";
import { createWord } from "../src/exports";
import { mkdir, writeFile } from "node:fs/promises";

const empty = () => ({ ...seed().career, entries: [] });
test("통합 저장: 기존 기록 ID·내용·확인항목을 그대로 보존하고 기본 정보와 신규 기록을 함께 반영", () => {
  const base = seed().career;
  const snapshot = structuredClone(base);
  const added = {
    ...newCareerRow("certificate"),
    title: "검증 자격",
    start: "2026-01-01",
  };
  const review = reviewCareer(
    base,
    { ...base.profile, phone: "010-0000-0000" },
    [...base.entries.map(entryToRow), added],
    base.confirmed,
  );
  assert.equal(review.valid, true, JSON.stringify(review.errors));
  assert.deepEqual(
    base.entries.map(e=>review.career.entries.find(x=>x.id===e.id)),
    base.entries,
  );
  assert.equal(review.career.profile.phone, "010-0000-0000");
  assert.deepEqual(base, snapshot);
});
test("통합 저장: 기존 행 누락·중복 ID·기본 정보 누락·이메일 오류 차단", () => {
  const base = seed().career;
  const rows = base.entries.map(entryToRow);
  assert.equal(
    reviewCareer(base, base.profile, rows.slice(1), []).valid,
    false,
  );
  assert.equal(
    reviewCareer(base, base.profile, [...rows, rows[0]], []).valid,
    false,
  );
  assert.equal(
    reviewCareer(base, { ...base.profile, name: "" }, rows, []).valid,
    false,
  );
  assert.equal(
    reviewCareer(base, { ...base.profile, email: "invalid" }, rows, []).valid,
    false,
  );
});
test("통합 저장: 기존 행과 뒤쪽 행 중복·부분 입력·역전 날짜 차단", () => {
  const base = seed().career;
  const rows = base.entries.map(entryToRow);
  assert.equal(
    reviewCareer(
      base,
      base.profile,
      [{ ...rows[0], id: crypto.randomUUID() }, ...rows],
      [],
    ).valid,
    false,
  );
  const one = {
    ...newCareerRow("career"),
    title: "인턴",
    start: "2026-02-01",
    end: "2026-01-01",
  };
  assert.equal(reviewCareer(empty(), base.profile, [one], []).valid, false);
  assert.equal(
    reviewCareer(empty(), base.profile, [{ ...one, title: "" }], []).valid,
    false,
  );
});
for (const scale of ["4.5", "4.3", "4"])
  test(`통합 학점: ${scale} 만점은 허용, 초과는 거절`, () => {
    const base = empty();
    const row = {
      ...newCareerRow("education"),
      title: "학교",
      subtype: "대학교",
      start: "2024-03-01",
      ongoing: true,
      scale,
      value: scale,
    };
    assert.equal(reviewCareer(base, base.profile, [row], []).valid, true);
    assert.equal(
      reviewCareer(
        base,
        base.profile,
        [{ ...row, value: String(Number(scale) + 0.01) }],
        [],
      ).valid,
      false,
    );
  });
test("통합 학점 기본 4.5·0·빈칸, 100건 이상의 기존 기록, 빈 새 행", () => {
  const base = empty();
  const row = {
    ...newCareerRow("education"),
    title: "학교",
    subtype: "대학교",
    start: "2024-03-01",
    ongoing: true,
    value: "4.2",
  };
  assert.equal(
    reviewCareer(base, base.profile, [row], []).career.entries[0].scale,
    4.5,
  );
  assert.equal(
    reviewCareer(base, base.profile, [{ ...row, value: "0" }], []).career
      .entries[0].value,
    0,
  );
  assert.equal(
    reviewCareer(base, base.profile, [{ ...row, value: "" }], []).career
      .entries[0].value,
    null,
  );
  assert.equal(
    reviewCareer(base, base.profile, [newCareerRow("education")], []).career
      .entries.length,
    0,
  );
  const many = Array.from({ length: 110 }, (_, i) => ({
    ...newCareerRow("certificate"),
    title: `자격${i}`,
    start: "2026-01-01",
  }));
  assert.equal(reviewCareer(base, base.profile, many, []).valid, true);
});
test("문서 초안: 분류·명시된 날짜·학점만 추출, 원문 보존, 미확인 날짜는 빈칸", () => {
  const text =
    "학력\n검증대학교 | 항공서비스학과\n2024.3.1 ~ 현재 · 학점 4.2 / 4.5 대학교\n공인외국어\nTOEIC | ETS\n2026-01-01 점수 800\n봉사활동\n- 안내 봉사\n날짜 확인 필요";
  const rows = suggestDocumentRows(text, "activity");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].start, "2024-03-01");
  assert.equal(rows[0].scale, "4.5");
  assert.equal(rows[1].value, "800");
  assert.equal(rows[2].start, "");
  assert.match(rows[2].description, /날짜 확인 필요/);
});
test("문서 초안: 빈 파일·크기·지원하지 않는 형식·텍스트 없는 PDF·긴 미분류 문단 차단", () => {
  assert.throws(() => documentKind("x.doc", 1), /docx/);
  assert.throws(() => documentKind("x.pdf", 0), /빈 파일/);
  assert.throws(() => documentKind("x.pdf", 10485761), /10MB/);
  assert.throws(() => suggestDocumentRows(" ", "activity"), /텍스트/);
  assert.throws(
    () => suggestDocumentRows("x".repeat(2001), "activity"),
    /2,000/,
  );
});
test("실제 DOCX 내보내기 → 브라우저용 읽기 → 모든 기록 제목·분류 복원", async () => {
  const s = seed();
  const blob = await createWord(s.career, s.criteria);
  const bytes = await blob.arrayBuffer();
  const text = await readDocument(new File([bytes], "통합입력-검증.docx"));
  const rows = suggestDocumentRows(text, "activity");
  assert.equal(rows.length, s.career.entries.length);
  for (const entry of s.career.entries)
    assert.ok(
      rows.some(
        (r) => r.title === entry.title && r.category === entry.category,
      ),
      entry.title,
    );
  await mkdir("artifacts", { recursive: true });
  await writeFile("artifacts/통합입력-검증.docx", Buffer.from(bytes));
});
test("손상 DOCX 읽기 실패는 사용자 안내로 반환", async () => {
  await assert.rejects(
    readDocument(new File(["broken"], "broken.docx")),
    /문서를 읽지 못했습니다/,
  );
});
function pdfFixture(text: string) {
  const stream = `BT /F1 12 Tf 30 750 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let value = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(value.length);
    value += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = value.length;
  value += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((o) => String(o).padStart(10, "0") + " 00000 n ")
    .join(
      "\n",
    )}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(value).buffer;
}
test("실제 PDF 엔진: 텍스트 추출·빈 텍스트 거절·손상 PDF 거절", async () => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const bytes = pdfFixture("TOEIC 2026-01-01");
  assert.match(await extractPdfText(pdfjs, bytes.slice(0)), /TOEIC 2026-01-01/);
  await assert.rejects(extractPdfText(pdfjs, pdfFixture("")), /텍스트/);
  await assert.rejects(
    extractPdfText(pdfjs, new TextEncoder().encode("bad").buffer),
  );
  await mkdir("artifacts", { recursive: true });
  await writeFile("artifacts/editor-test.pdf", Buffer.from(bytes));
});
