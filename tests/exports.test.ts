import test from "node:test";
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import ExcelJS from "exceljs";
import { seed } from "../src/seed";
import { createWord, createExcel } from "../src/exports";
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
