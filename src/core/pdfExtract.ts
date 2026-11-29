/**
 * @file src/core/pdfExtract.ts
 * Dynamic, bundled client-side PDF text extraction using pdfjs-dist.
 * Never loads workers from external CDNs; caps extraction at 10 pages and 5 MB.
 */

export const MAX_PDF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 10;

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  pagesProcessed: number;
  isScanned: boolean;
}

/**
 * Extracts selectable text from up to the first 10 pages of a PDF ArrayBuffer
 * using a dynamically imported `pdfjs-dist` bundle and local worker.
 *
 * @param buffer - Raw PDF file bytes.
 * @returns Extracted text, page counts, and whether the PDF appears to be a scan.
 */
export async function extractTextFromPdfBytes(
  buffer: ArrayBuffer
): Promise<PdfExtractionResult> {
  if (!buffer || buffer.byteLength === 0) {
    return { text: '', pageCount: 0, pagesProcessed: 0, isScanned: true };
  }
  if (buffer.byteLength > MAX_PDF_SIZE_BYTES) {
    throw new Error('File exceeds the 5 MB limit.');
  }

  const isNodeEnv = typeof process !== 'undefined' && Boolean(process.versions?.node);
  const pdfjs = isNodeEnv
    ? await import('pdfjs-dist/legacy/build/pdf.mjs')
    : await import('pdfjs-dist');
  if (isNodeEnv) {
    // Register legacy worker in-process for Node/Vitest without Vite /@fs/ URL resolution
    await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  } else {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    if (pdfjs.GlobalWorkerOptions && workerMod?.default) {
      pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
    }
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
  });

  const pdfDoc = await loadingTask.promise;
  const pagesToRead = Math.min(pdfDoc.numPages, MAX_PDF_PAGES);
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item: unknown) =>
        typeof item === 'object' && item !== null && 'str' in item
          ? String((item as { str: unknown }).str)
          : ''
      )
      .filter(Boolean);
    if (strings.length > 0) {
      pageTexts.push(strings.join(' '));
    }
  }

  const combined = pageTexts.join('\n').trim();
  return {
    text: combined,
    pageCount: pdfDoc.numPages,
    pagesProcessed: pagesToRead,
    isScanned: combined.length === 0,
  };
}
