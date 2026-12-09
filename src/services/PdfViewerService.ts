import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PositionedTextItem {
  page: number;
  text: string;
  x: number; // normalized 0..1 left
  y: number; // normalized 0..1 top
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  confidence?: number; // OCR word confidence (0–100), not a probability
}

export interface ExtractedPageContent {
  page: number;
  fullText: string;
  lines: Array<{
    text: string;
    y: number;
    items: PositionedTextItem[];
  }>;
  items: PositionedTextItem[];
}

export interface PdfTextExtractionPayload {
  pageCount: number;
  pages: ExtractedPageContent[];
  combinedText: string;
  totalMeaningfulChars: number;
}

export interface RenderHandle {
  cancel: () => void;
  promise: Promise<{
    width: number;
    height: number;
    naturalWidth: number;
    naturalHeight: number;
  }>;
}

export class PdfViewerService {
  /**
   * Loads a PDFDocumentProxy safely by cloning the Uint8Array so PDF.js worker
   * transfer never detaches the caller's original immutable PDF bytes.
   * Uses the polyfilled legacy build so all browsers render cleanly without ES2026 gaps.
   */
  static async loadDocument(bytes: Uint8Array): Promise<pdfjsLib.PDFDocumentProxy> {
    const safeCopy = new Uint8Array(bytes.byteLength);
    safeCopy.set(bytes);
    const loadingTask = pdfjsLib.getDocument({
      data: safeCopy,
      useSystemFonts: true,
      // Explicit same-origin resources; no CDN lookup.
      cMapUrl: new URL(`${import.meta.env.BASE_URL}local-assets/cmaps/`, window.location.href).href,
      cMapPacked: true,
      standardFontDataUrl: new URL(`${import.meta.env.BASE_URL}local-assets/standard_fonts/`, window.location.href).href,
      wasmUrl: new URL(`${import.meta.env.BASE_URL}local-assets/wasm/`, window.location.href).href,
      iccUrl: new URL(`${import.meta.env.BASE_URL}local-assets/iccs/`, window.location.href).href,
    });
    return loadingTask.promise;
  }

  static async releaseDocument(pdfDoc: pdfjsLib.PDFDocumentProxy | null): Promise<void> {
    if (!pdfDoc) return;
    try {
      await pdfDoc.loadingTask.destroy();
    } catch {
      // Ignore cleanup errors on already-released docs
    }
  }

  /**
   * Starts a cancellable render of a given page (1-indexed) onto a visible HTMLCanvasElement.
   */
  static startRenderPageToCanvas(
    pdfDoc: pdfjsLib.PDFDocumentProxy,
    pageNumber: number,
    canvas: HTMLCanvasElement,
    scale: number
  ): RenderHandle {
    let activeTask: pdfjsLib.RenderTask | null = null;
    let isCancelled = false;

    const promise = (async () => {
      const page = await pdfDoc.getPage(pageNumber);
      if (isCancelled) {
        throw new Error('RENDER_CANCELLED');
      }

      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      canvas.style.width = `${Math.max(1, Math.floor(viewport.width))}px`;
      canvas.style.height = `${Math.max(1, Math.floor(viewport.height))}px`;

      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('No se pudo inicializar el lienzo del visor PDF.');
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, canvas.width, canvas.height);

      const renderTask = page.render({
        canvasContext: context,
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      activeTask = renderTask;

      await renderTask.promise;

      return {
        width: Math.floor(viewport.width),
        height: Math.floor(viewport.height),
        naturalWidth: baseViewport.width,
        naturalHeight: baseViewport.height,
      };
    })();

    return {
      cancel: () => {
        isCancelled = true;
        try {
          activeTask?.cancel();
        } catch {
          // Ignore cancellation errors
        }
      },
      promise,
    };
  }

  /**
   * Extracts structured text items and their normalized (0..1) coordinates across all pages.
   */
  static async extractPositionedText(bytes: Uint8Array): Promise<PdfTextExtractionPayload> {
    const pdfDoc = await this.loadDocument(bytes);
    try {
      const pages: ExtractedPageContent[] = [];
      let combinedText = '';

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();

        const items: PositionedTextItem[] = [];

        for (const rawItem of textContent.items) {
          if (!('str' in rawItem)) continue;
          const str = rawItem.str;
          if (!str || !str.trim()) continue;

          const tx = pdfjsLib.Util.transform(viewport.transform, rawItem.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(rawItem.height) || 12;
          const itemWidth = Math.max(rawItem.width * viewport.scale, 4);

          const left = Math.max(0, Math.min(1, tx[4] / viewport.width));
          const top = Math.max(0, Math.min(1, (tx[5] - fontHeight) / viewport.height));
          const width = Math.max(0.005, Math.min(1 - left, itemWidth / viewport.width));
          const height = Math.max(0.01, Math.min(1 - top, (fontHeight * 1.25) / viewport.height));

          items.push({
            page: pageNum,
            text: str,
            x: left,
            y: top,
            width,
            height,
          });
        }

        const sorted = [...items].sort((a, b) => {
          if (Math.abs(a.y - b.y) > 0.012) return a.y - b.y;
          return a.x - b.x;
        });

        const lines: ExtractedPageContent['lines'] = [];
        for (const item of sorted) {
          const existingLine = lines.find((line) => Math.abs(line.y - item.y) <= 0.012);
          if (existingLine) {
            existingLine.items.push(item);
          } else {
            lines.push({ text: '', y: item.y, items: [item] });
          }
        }

        for (const line of lines) {
          line.items.sort((a, b) => a.x - b.x);
          line.text = line.items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
        }

        const pageText = lines.map((l) => l.text).join('\n');
        combinedText += (combinedText ? '\n' : '') + pageText;

        pages.push({
          page: pageNum,
          fullText: pageText,
          lines,
          items,
        });
      }

      const totalMeaningfulChars = combinedText.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').length;

      return {
        pageCount: pdfDoc.numPages,
        pages,
        combinedText,
        totalMeaningfulChars,
      };
    } finally {
      await this.releaseDocument(pdfDoc);
    }
  }

  /**
   * Renders a PDF page onto an offscreen canvas with subtle grayscale & contrast enhancement
   * so Tesseract.js local OCR handles scanned, low-contrast, or slightly tilted pages reliably.
   */
  static async renderPageForOcr(
    bytes: Uint8Array,
    pageNumber: number,
    scale = 2.2
  ): Promise<HTMLCanvasElement> {
    const pdfDoc = await this.loadDocument(bytes);
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const safeScale = Math.min(scale, Math.sqrt(12_000_000 / (base.width * base.height)));
      const viewport = page.getViewport({ scale: safeScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo preparar la imagen para OCR local.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      }).promise;

      try {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.28 + 136));
          data[i] = contrasted;
          data[i + 1] = contrasted;
          data[i + 2] = contrasted;
        }
        ctx.putImageData(imageData, 0, 0);
      } catch {
        // Fallback to raw rendered canvas
      }

      return canvas;
    } finally {
      await this.releaseDocument(pdfDoc);
    }
  }
}
