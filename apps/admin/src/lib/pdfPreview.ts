import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// pdf.js parses in a web worker: a same-origin file Vite emits (admin CSP: worker-src 'self')
GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Width of the drawn page in px: the website shows it instead of the PDF, also full screen in its
 * lightbox (up to 1120 px wide), so it stays sharp on high-density screens.
 */
export const PDF_PREVIEW_WIDTH = 2400;
const PDF_PREVIEW_QUALITY = 0.9;

/**
 * Draws the first page of a PDF as a webp picture, for places that cannot show a PDF (the
 * website's certificate cards). `source` is the file's bytes, or its URL (the fetch needs CORS
 * on the file's host and the host in the admin CSP `connect-src`).
 */
export async function drawPdfFirstPage(source: ArrayBuffer | string): Promise<Blob> {
  const loadingTask = getDocument(typeof source === 'string' ? { url: source } : { data: source });
  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const pageAtFullSize = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: PDF_PREVIEW_WIDTH / pageAtFullSize.width });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not export the PDF page'))),
        'image/webp',
        PDF_PREVIEW_QUALITY,
      );
    });
  } finally {
    await loadingTask.destroy();
  }
}
