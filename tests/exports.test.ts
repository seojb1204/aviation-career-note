import test from "node:test";
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import ExcelJS from "exceljs";
import { seed } from "../src/seed";
import { createWord, createExcel, createStaffExcel } from "../src/exports";
test("교수자 Excel은 두 시트에서 학생별 한 줄과 이름이 있는 개별 기록을 보인다", async () => {
  const first = seed();
  const second = seed();
  second.career.profile.name = "이서연";
  second.career.profile.studentId = "20260002";
  second.career.entries = [];
  first.career.entries[0].value = 0;
  const blob = await createStaffExcel([first, second].map((state, index) => ({
    career: state.career, criteria: state.criteria, currentOwnerId: `student-${index}`, updatedAt: "2026-12-01T00:00:00Z",
  })));
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await blob.arrayBuffer()) as any);
  assert.deepEqual(book.worksheets.map(sheet => sheet.name), ["학생별 요약", "기록 상세"]);
  const summary = book.worksheets[0];
  assert.equal(summary.rowCount, 3);
  assert.equal(summary.getRow(2).getCell(1).value, "김하늘");
  assert.equal(summary.getRow(3).getCell(1).value, "이서연");
  assert.equal(summary.getRow(3).getCell(2).value, "20260002");
  assert.equal(summary.getRow(3).getCell(6).value, 0);
  const detail = book.worksheets[1];
  assert.equal(detail.rowCount, first.career.entries.length + 1);
  assert.equal(detail.getRow(2).getCell(1).value, "김하늘");
  assert.equal(detail.getRow(2).getCell(10).value, 0);
});
test("실제 XLSX 생성 후 다시 열어 한글·0값·전체 활동·표 구조 검증", async () => {
  const s = seed();
  s.career.entries[0].value = 0;
  const blob = await createExcel([{ career: s.career, criteria: s.criteria }]);
  const data = Buffer.from(await blob.arrayBuffer());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data as any);
  assert.equal(
    workbook.getWorksheet("전체 활동")!.rowCount,
    s.career.entries.length + 1,
  );
  assert.equal(
    workbook.getWorksheet("기본 정보")!.getRow(2).getCell(2).value,
    "김하늘",
  );
  assert.equal(
    workbook.getWorksheet("전체 활동")!.getRow(2).getCell(9).value,
    0,
  );
  assert.equal(workbook.getWorksheet("역량 현황")!.rowCount, 7);
  assert.equal(workbook.worksheets[0].name,'학생별 요약');
  const summary=workbook.worksheets[0];
  assert.equal(summary.rowCount,2);
  assert.equal(summary.getRow(2).getCell(1).value,'김하늘');
  assert.equal(summary.getRow(2).getCell(2).value,s.career.profile.studentId);
  assert.equal(summary.getRow(2).getCell(9).value,4.2);
  assert.ok(JSON.stringify(summary.getRow(2).values).includes('TOEIC'));
  assert.notEqual(summary.getRow(2).alignment.wrapText,true); // XLSX omits the default false value.
  await mkdir("artifacts", { recursive: true });
  await writeFile("artifacts/가상학생_검증.xlsx", data);
});
test("실제 DOCX 파일 생성", async () => {
  const s = seed();
  const b = await createWord(s.career, s.criteria);
  assert.ok(b.size > 1000);
  await mkdir("artifacts", { recursive: true });
  await writeFile(
    "artifacts/가상학생_검증.docx",
    Buffer.from(await b.arrayBuffer()),
  );
});
test("최신 기록 Excel: 학생별 식별자·자료 구분·저장 시각을 보존하고 제출본으로 표시하지 않음", async () => {
  const s = seed();
  const blob = await createExcel(
    ["student-a", "student-b"].map((currentOwnerId) => ({
      career: s.career,
      criteria: s.criteria,
      currentOwnerId,
      updatedAt: "2026-11-30T00:00:00Z",
    })),
  );
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await blob.arrayBuffer()) as any);
  const sheet = workbook.getWorksheet("기본 정보")!;
  assert.equal(sheet.getRow(2).getCell(1).value, "student-a");
  assert.equal(sheet.getRow(3).getCell(1).value, "student-b");
  assert.equal(sheet.getRow(2).getCell(10).value, "최신 저장 기록");
  assert.equal(sheet.getRow(2).getCell(11).value, "2026-11-30T00:00:00Z");
});
