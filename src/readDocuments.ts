async function readPdf(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error("PDF files must be 10 MB or smaller.");
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useSystemFonts: false,
    disableFontFace: true
  });
  const timer = setTimeout(() => void task.destroy(), 30000);
  try {
    const document = await task.promise;
    if (document.numPages > 100) throw new RangeError("Choose a PDF with up to 100 pages.");
    const pages = [];
    let length = 0;
    for (let n = 1; n <= document.numPages; n++) {
      const page = await document.getPage(n);
      const content = await page.getTextContent();
      const text = content.items.map(item => "str" in item ? item.str : "").join(" ").trim();
      page.cleanup();
      if (!text) continue;
      length += text.length;
      if (length > 32000) throw new RangeError("PDF text exceeds 32,000 characters.");
      pages.push(`Page ${n}\n${text}`);
    }
    if (!pages.length) throw new RangeError("No readable text. Scanned PDFs require OCR first.");
    return pages.join("\n\n");
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error("Cannot read this PDF. Choose an unlocked PDF with selectable text.");
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

export async function readDocuments(files: File[]) {
  if (files.length > 8) throw new Error("Choose up to eight files.");
  const documents = [];
  let total = 0;
  const names = new Set<string>();
  for (const file of files) {
    const name = file.name.toLowerCase();
    if (names.has(name)) throw new Error("Use unique file names.");
    names.add(name);
    let text: string;
    if (name.endsWith(".pdf")) {
      text = await readPdf(file);
    } else {
      if (!/\.(md|txt)$/.test(name) || file.size > 128000) {
        throw new Error("Choose a PDF, .txt or .md file with up to 32,000 characters.");
      }
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    }
    total += Array.from(text).length;
    if (!text.trim() || total > 32000) throw new Error("Use nonempty files with up to 32,000 characters in total.");
    documents.push({ name: file.name, text });
  }
  return documents.length === 1 ? documents[0] : { documents };
}
