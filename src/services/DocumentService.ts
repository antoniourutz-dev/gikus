import type {
  AnalysisProgress,
  DocumentPayload,
  LanguageCode,
  PatientExtractionResult,
} from '../types/bihotz';
import { getTranslations } from '../i18n/translations';
import { LocalOcrService } from './LocalOcrService';
import { PatientExtractionService } from './PatientExtractionService';
import { PdfViewerService } from './PdfViewerService';

export class DocumentService {
  /**
   * Computes a real SHA-256 hex digest locally via Web Crypto API for integrity verification.
   */
  static async computeSha256(bytes: Uint8Array): Promise<string> {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Validates that an uploaded File is strictly a PDF (MIME or extension + PDF magic bytes %PDF-).
   */
  static async ingestFile(
    file: File,
    options?: { isSyntheticDemo?: boolean; demoScenarioId?: string }
  ): Promise<DocumentPayload> {
    const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === 'application/pdf' || file.type === '';

    if (!isPdfExt && !isPdfMime) {
      throw new Error('ONLY_PDF_ALLOWED');
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Check %PDF- header bytes
    if (
      bytes.length < 5 ||
      bytes[0] !== 0x25 || // %
      bytes[1] !== 0x50 || // P
      bytes[2] !== 0x44 || // D
      bytes[3] !== 0x46 || // F
      bytes[4] !== 0x2d // -
    ) {
      throw new Error('INVALID_PDF_HEADER');
    }

    const sha256 = await this.computeSha256(bytes);

    return {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      originalFileName: file.name,
      sizeBytes: bytes.byteLength,
      sha256,
      bytes,
      loadedAt: new Date().toISOString(),
      isSyntheticDemo: Boolean(options?.isSyntheticDemo),
      demoScenarioId: options?.demoScenarioId,
    };
  }

  static async ingestBytes(
    bytes: Uint8Array,
    fileName: string,
    options?: { isSyntheticDemo?: boolean; demoScenarioId?: string }
  ): Promise<DocumentPayload> {
    const sha256 = await this.computeSha256(bytes);
    return {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      originalFileName: fileName,
      sizeBytes: bytes.byteLength,
      sha256,
      bytes,
      loadedAt: new Date().toISOString(),
      isSyntheticDemo: Boolean(options?.isSyntheticDemo),
      demoScenarioId: options?.demoScenarioId,
    };
  }

  /**
   * Runs the two-stage local document recognition pipeline:
   * Method 1: Direct PDF.js text + bounding box extraction
   * Method 2: Local Tesseract.js OCR fallback when the PDF is scanned or lacks text
   */
  static async analyzeDocument(
    payload: DocumentPayload,
    language: LanguageCode,
    onProgress: (progress: AnalysisProgress) => void
  ): Promise<PatientExtractionResult> {
    const t = getTranslations(language).receive.analyzingSteps;

    onProgress({ stepIndex: 0, message: t.reading, percent: 18 });

    // Method 1: Direct text extraction via PDF.js
    const textPayload = await PdfViewerService.extractPositionedText(payload.bytes);

    onProgress({ stepIndex: 1, message: t.identifyingPatient, percent: 45, method: 'pdf_text' });

    const directResult = PatientExtractionService.extract(textPayload, 'pdf_text');

    // Determine if the document is scanned (little or no embedded text)
    const needsLocalOcr =
      textPayload.totalMeaningfulChars < 45 ||
      (directResult.nameStatus === 'not_found' &&
        directResult.cicStatus === 'not_found' &&
        textPayload.totalMeaningfulChars < 120);

    if (!needsLocalOcr) {
      onProgress({ stepIndex: 2, message: t.locatingCic, percent: 75, method: 'pdf_text' });
      await this.shortStepPause(140);
      onProgress({ stepIndex: 3, message: t.checkingEntity, percent: 95, method: 'pdf_text' });
      await this.shortStepPause(140);
      return directResult;
    }

    // Method 2: Local OCR via Tesseract.js
    onProgress({ stepIndex: 1, message: t.runningOcr, percent: 35, method: 'local_ocr' });

    try {
      const ocrPayload = await LocalOcrService.extractViaLocalOcr(
        payload.bytes,
        textPayload.pageCount,
        (ocrPct) => {
          const mapped = 35 + Math.round(ocrPct * 0.45);
          onProgress({
            stepIndex: ocrPct < 50 ? 1 : 2,
            message: ocrPct < 50 ? t.identifyingPatient : t.locatingCic,
            percent: Math.min(88, mapped),
            method: 'local_ocr',
          });
        }
      );

      onProgress({ stepIndex: 3, message: t.checkingEntity, percent: 94, method: 'local_ocr' });
      const ocrResult = PatientExtractionService.extract(ocrPayload, 'local_ocr');
      return ocrResult;
    } catch {
      // Never invent data if OCR fails; return empty fields for manual entry
      return {
        nombreApellidos: '',
        cic: '',
        entidadDerivacion: '',
        isBihotzEntity: false,
        nameStatus: 'not_found',
        cicStatus: 'not_found',
        entityStatus: 'not_found',
        method: 'manual',
        pageCount: textPayload.pageCount,
        highlights: [],
        warnings: [
          'No ha sido posible completar el reconocimiento automático del documento escaneado. Introduce el nombre y el CIC manualmente consultando el visor.',
        ],
      };
    }
  }

  private static shortStepPause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
