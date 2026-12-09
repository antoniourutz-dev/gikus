import { createWorker } from 'tesseract.js';
import {
  PdfViewerService,
  type ExtractedPageContent,
  type PdfTextExtractionPayload,
  type PositionedTextItem,
} from './PdfViewerService';

interface OcrWordCandidate {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export class LocalOcrService {
  /**
   * Executes local OCR in the browser using Tesseract.js across pages of a scanned PDF.
   * Never sends images or patient data to remote AI services.
   */
  static async extractViaLocalOcr(
    bytes: Uint8Array,
    pageCount: number,
    onProgress?: (percent: number) => void
  ): Promise<PdfTextExtractionPayload> {
    // Limit OCR scan to first 3 pages where referral header & patient data live
    const pagesToScan = Math.min(Math.max(pageCount, 1), 3);
    const pages: ExtractedPageContent[] = [];
    let combinedText = '';

    const worker = await createWorker('spa', 1, {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          onProgress?.(Math.round(msg.progress * 100));
        }
      },
    });

    try {
      for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
        const canvas = await PdfViewerService.renderPageForOcr(bytes, pageNum, 2.2);
        const result = await worker.recognize(canvas);

        const imgW = canvas.width || 1;
        const imgH = canvas.height || 1;

        const items: PositionedTextItem[] = [];
        const rawWords = this.collectWords(result.data);

        for (const word of rawWords) {
          const clean = word.text.trim();
          if (!clean) continue;
          const x = Math.max(0, Math.min(1, word.bbox.x0 / imgW));
          const y = Math.max(0, Math.min(1, word.bbox.y0 / imgH));
          const width = Math.max(0.005, Math.min(1 - x, (word.bbox.x1 - word.bbox.x0) / imgW));
          const height = Math.max(0.01, Math.min(1 - y, (word.bbox.y1 - word.bbox.y0) / imgH));

          items.push({
            page: pageNum,
            text: clean,
            x,
            y,
            width,
            height,
          });
        }

        // Build lines from positioned words if available, otherwise fall back to OCR text lines
        const lines: ExtractedPageContent['lines'] = [];
        if (items.length > 0) {
          const sorted = [...items].sort((a, b) => {
            if (Math.abs(a.y - b.y) > 0.015) return a.y - b.y;
            return a.x - b.x;
          });
          for (const item of sorted) {
            const line = lines.find((l) => Math.abs(l.y - item.y) <= 0.015);
            if (line) {
              line.items.push(item);
            } else {
              lines.push({ text: '', y: item.y, items: [item] });
            }
          }
          for (const line of lines) {
            line.items.sort((a, b) => a.x - b.x);
            line.text = line.items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
          }
        }

        const pageText =
          lines.length > 0
            ? lines.map((l) => l.text).join('\n')
            : (result.data.text || '').trim();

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
        pageCount,
        pages,
        combinedText,
        totalMeaningfulChars,
      };
    } finally {
      await worker.terminate();
    }
  }

  /**
   * Extracts word bounding boxes across Tesseract.js v5/v6 block/paragraph/line/word hierarchy.
   */
  private static collectWords(data: unknown): OcrWordCandidate[] {
    const out: OcrWordCandidate[] = [];
    if (!data || typeof data !== 'object') return out;

    const record = data as Record<string, unknown>;

    if (Array.isArray(record.words)) {
      for (const w of record.words) {
        if (w && typeof w === 'object' && 'text' in w && 'bbox' in w) {
          out.push(w as OcrWordCandidate);
        }
      }
      if (out.length > 0) return out;
    }

    if (Array.isArray(record.blocks)) {
      for (const block of record.blocks) {
        const paragraphs = (block as { paragraphs?: unknown[] })?.paragraphs;
        if (!Array.isArray(paragraphs)) continue;
        for (const para of paragraphs) {
          const lines = (para as { lines?: unknown[] })?.lines;
          if (!Array.isArray(lines)) continue;
          for (const line of lines) {
            const words = (line as { words?: unknown[] })?.words;
            if (!Array.isArray(words)) continue;
            for (const w of words) {
              if (w && typeof w === 'object' && 'text' in w && 'bbox' in w) {
                out.push(w as OcrWordCandidate);
              }
            }
          }
        }
      }
    }

    return out;
  }
}
