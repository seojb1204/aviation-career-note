import { checkDocumentText, documentKind } from "./documentDraft";
import { extractPdfText } from "./pdfText";

export async function readDocument(file: File): Promise<string> {
  const kind = documentKind(file.name, file.size);
  const bytes = await file.arrayBuffer();
  try {
    if (kind === "docx") {
      const mammoth = await import("mammoth/mammoth.browser");
      return checkDocumentText(
        (await mammoth.extractRawText({ arrayBuffer: bytes })).value,
      );
    }
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return await extractPdfText(pdfjs, bytes);
  } catch (error) {
    const message = (error as Error).message;
    if (/주세|없습니다|지원하지/.test(message)) throw error;
    throw Error(
      "문서를 읽지 못했습니다. 암호가 없고 정상적으로 열리는 PDF·DOCX인지 확인해 주세요. 입력 중인 기록은 유지됩니다.",
    );
  }
}
