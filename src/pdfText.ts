import { checkDocumentText, MAX_DOCUMENT_TEXT } from "./documentDraft";

export async function extractPdfText(
  pdfjs: typeof import("pdfjs-dist"),
  bytes: ArrayBuffer,
) {
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw Error("PDF는 50쪽 이하로 나누어 주세요.");
    let text = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let lastY: number | undefined;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        if (lastY !== undefined && Math.abs(item.transform[5] - lastY) > 3)
          text += "\n";
        text += item.str + (item.hasEOL ? "\n" : " ");
        lastY = item.transform[5];
      }
      text += "\n";
      page.cleanup();
      if (text.length > MAX_DOCUMENT_TEXT)
        throw Error("문서 내용은 100,000자 이하로 나누어 주세요.");
    }
    return checkDocumentText(text);
  } finally {
    await task.destroy();
  }
}
