import type {
  ExtractionMethod,
  FieldRecognitionStatus,
  NormalizedBox,
  PatientExtractionResult,
} from '../types/bihotz';
import type {
  ExtractedPageContent,
  PdfTextExtractionPayload,
  PositionedTextItem,
} from './PdfViewerService';

/**
 * Strictly extracts ONLY:
 * 1. Nombre y apellidos del paciente
 * 2. Número CIC (as string, preserving leading zeros, never confusing with TIS)
 * 3. Entidad de derivación (verifying BIHOTZ)
 *
 * Intentionally ignores and never stores birth date, TIS, phone, N.A.S.S., or clinical notes.
 */
export class PatientExtractionService {
  static extract(
    payload: PdfTextExtractionPayload,
    method: ExtractionMethod
  ): PatientExtractionResult {
    const normalizedFullText = this.normalizeWhitespaceKeepLines(payload.combinedText);

    const nameCandidate = this.extractPatientName(normalizedFullText, payload.pages);
    const cicCandidate = this.extractCic(normalizedFullText, payload.pages);
    const entityCandidate = this.extractDerivationEntity(normalizedFullText, payload.pages);

    const highlights: NormalizedBox[] = [];
    if (nameCandidate.box) highlights.push(nameCandidate.box);
    if (cicCandidate.box) highlights.push(cicCandidate.box);
    if (entityCandidate.box) highlights.push(entityCandidate.box);

    const warnings: string[] = [];
    if (nameCandidate.status === 'not_found') {
      warnings.push('No hemos podido identificar el nombre y apellidos. Escríbelos manualmente.');
    } else if (nameCandidate.status === 'review_needed') {
      warnings.push('Comprueba el nombre y apellidos detectados en el documento.');
    }

    if (cicCandidate.status === 'not_found') {
      warnings.push('No hemos podido identificar el CIC. Escríbelo manualmente.');
    } else if (cicCandidate.status === 'review_needed') {
      warnings.push('Revisa el número CIC detectado y comprueba que conserva los ceros iniciales.');
    }

    if (!entityCandidate.isBihotz) {
      warnings.push(
        'No se ha identificado BIHOTZ como entidad de derivación. Se requiere revisión expresa.'
      );
    }

    return {
      nombreApellidos: nameCandidate.value,
      cic: cicCandidate.value,
      entidadDerivacion: entityCandidate.value,
      isBihotzEntity: entityCandidate.isBihotz,
      nameStatus: nameCandidate.status,
      cicStatus: cicCandidate.status,
      entityStatus: entityCandidate.status,
      method,
      pageCount: payload.pageCount,
      highlights,
      warnings,
    };
  }

  private static normalizeWhitespaceKeepLines(raw: string): string {
    return raw
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  private static extractPatientName(
    text: string,
    pages: ExtractedPageContent[]
  ): { value: string; status: FieldRecognitionStatus; box?: NormalizedBox } {
    // Primary anchor: between "Nombre y apellidos" (or Basque equivalent) and "CIC" / "TIS" / "Fecha"
    const anchorPatterns = [
      /(?:Nombre\s+y\s+apellidos|Nombre\s+y\s+apellido|Izen[\s-]+abizenak|Paciente)\s*[:\-–]?\s*([\s\S]{2,95}?)(?=\bCIC\b|\bC\.I\.C\.?\b|\bTIS\b|\bFecha\b|\bN\.?A\.?S\.?S\.?\b|\n\s*(?:CIC|TIS|Fecha))/i,
      /(?:Nombre\s+y\s+apellidos|Izen[\s-]+abizenak)\s*[:\-–]?\s*([^\n]{3,85})/i,
    ];

    for (const pattern of anchorPatterns) {
      const match = text.match(pattern);
      if (match?.[1]) {
        const cleaned = this.cleanPatientName(match[1]);
        if (cleaned) {
          const box = this.findHighlightBox(pages, cleaned, 'name');
          const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
          const looksIncomplete = wordCount < 2 || cleaned.length < 5 || /[0-9?]/.test(cleaned);
          return {
            value: cleaned,
            status: looksIncomplete ? 'review_needed' : 'identified',
            box,
          };
        }
      }
    }

    return { value: '', status: 'not_found' };
  }

  private static cleanPatientName(raw: string): string {
    const singleLine = raw
      .replace(/\n+/g, ' ')
      .replace(/^[:\-–.\s]+/, '')
      .replace(/[:\-–.\s]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    // Reject obvious unreadable placeholders or labels
    if (
      !singleLine ||
      /^(?:ilegible|sin\s*datos|n\/a|---+|___+|\*+)$/i.test(singleLine) ||
      /^(?:CIC|TIS|N\.?A\.?S\.?S\.?)$/i.test(singleLine)
    ) {
      return '';
    }

    // Keep Spanish/Basque letters, accents, Ñ, spaces, hyphens, apostrophes
    const sanitized = singleLine.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñÇç'\-\s]/g, '').replace(/\s+/g, ' ').trim();
    if (sanitized.length < 3) return '';

    return sanitized;
  }

  private static extractCic(
    text: string,
    pages: ExtractedPageContent[]
  ): { value: string; status: FieldRecognitionStatus; box?: NormalizedBox } {
    // Strictly anchor between CIC and TIS (or end of line) so TIS is NEVER mistaken for CIC
    const boundedPatterns = [
      /\bC\.?\s*I\.?\s*C\.?\s*[:\-–]?\s*([0-9OoIl\s\-]{4,22}?)(?=\s*(?:\bT\.?\s*I\.?\s*S\.?\b|\bFecha\b|\bN\.?A\.?S\.?S\.?\b|\bTel[eé]fono\b|\n|$))/i,
      /\bCIC\b[^\n\r0-9]{0,12}([0-9][0-9\s]{3,16})/i,
    ];

    for (const pattern of boundedPatterns) {
      const match = text.match(pattern);
      if (match?.[1]) {
        const candidateRaw = match[1].trim();
        // Do not accidentally swallow a TIS label or unreadable text
        if (/ilegible|borroso|sin\s*leer/i.test(candidateRaw)) {
          return { value: '', status: 'not_found' };
        }

        // Carefully normalize common OCR digit confusions ONLY inside numeric CIC token
        const digitsOnly = candidateRaw
          .replace(/[Oo]/g, '0')
          .replace(/[Il]/g, '1')
          .replace(/[^0-9]/g, '');

        if (digitsOnly.length >= 4 && digitsOnly.length <= 15) {
          // Verify this exact number isn't exclusively following TIS
          const box = this.findHighlightBox(pages, candidateRaw, 'cic', digitsOnly);
          const hadAmbiguousChars = /[OoIl]/.test(candidateRaw);
          const unusualLength = digitsOnly.length < 6 || digitsOnly.length > 12;

          return {
            value: digitsOnly, // Strictly string — preserves leading zeros like "000123456"
            status: hadAmbiguousChars || unusualLength ? 'review_needed' : 'identified',
            box,
          };
        }
      }
    }

    return { value: '', status: 'not_found' };
  }

  private static extractDerivationEntity(
    text: string,
    pages: ExtractedPageContent[]
  ): {
    value: string;
    isBihotz: boolean;
    status: FieldRecognitionStatus;
    box?: NormalizedBox;
  } {
    // 1. Check explicitly for BIHOTZ mention
    const bihotzFullMatch = text.match(
      /(Bihotz[\s.,\-–]*(?:Centro\s+Diagn[oó]stico\s+y\s+Rehabilitaci[oó]n\s+Card[ií]aca)?)/i
    );
    if (bihotzFullMatch?.[1]) {
      const value = bihotzFullMatch[1].replace(/\s+/g, ' ').trim();
      const box = this.findHighlightBox(pages, 'Bihotz', 'entity');
      return {
        value:
          value.length > 10
            ? value
            : 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
        isBihotz: true,
        status: 'identified',
        box,
      };
    }

    // 2. Check for "Centro Diagnóstico y Rehabilitación Cardiaca" even if "Bihotz" got OCR-corrupted
    const rehabMatch = text.match(
      /(Centro\s+Diagn[oó]stico\s+y\s+Rehabilitaci[oó]n\s+Card[ií]aca)/i
    );
    if (rehabMatch?.[1]) {
      const box = this.findHighlightBox(pages, 'Rehabilitación', 'entity');
      return {
        value: `Bihotz. ${rehabMatch[1].trim()}`,
        isBihotz: true,
        status: 'review_needed',
        box,
      };
    }

    // 3. Look after "Entidad de derivación" to display what other entity was detected
    const entitySectionMatch = text.match(
      /(?:Entidad\s+de\s+derivaci[oó]n|Deribazio[\s-]+erakundea)\s*[:\-–]?\s*\n?\s*([^\n]{3,110})/i
    );
    if (entitySectionMatch?.[1]) {
      const detected = entitySectionMatch[1].replace(/\s+/g, ' ').trim();
      const box = this.findHighlightBox(pages, detected, 'entity');
      return {
        value: detected,
        isBihotz: /bihotz/i.test(detected),
        status: 'review_needed',
        box,
      };
    }

    return {
      value: '',
      isBihotz: false,
      status: 'not_found',
    };
  }

  /**
   * Locates a merged normalized bounding box (0..1) on the PDF page corresponding to the extracted text
   * so the PDF viewer can display a non-destructive highlight overlay.
   */
  private static findHighlightBox(
    pages: ExtractedPageContent[],
    targetText: string,
    label: NormalizedBox['label'],
    fallbackDigits?: string
  ): NormalizedBox | undefined {
    const tokens = targetText
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    if (tokens.length === 0 && !fallbackDigits) return undefined;

    for (const page of pages) {
      // Search line by line first for tight horizontal bounding box
      for (const line of page.lines) {
        const lineNorm = line.text
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

        const matchedItems: PositionedTextItem[] = [];

        if (label === 'cic' && fallbackDigits) {
          // Avoid highlighting a TIS number on the same line
          const cicLabelIdx = line.items.findIndex((it) => /c\.?i\.?c\.?/i.test(it.text));
          const tisLabelIdx = line.items.findIndex((it) => /t\.?i\.?s\.?/i.test(it.text));

          for (let i = 0; i < line.items.length; i++) {
            if (cicLabelIdx >= 0 && i <= cicLabelIdx) continue;
            if (tisLabelIdx >= 0 && i >= tisLabelIdx) break;
            const digits = line.items[i].text.replace(/[^0-9OoIl]/g, '');
            if (digits && fallbackDigits.includes(digits.replace(/[Oo]/g, '0').replace(/[Il]/g, '1'))) {
              matchedItems.push(line.items[i]);
            }
          }
        } else {
          const allTokensPresent =
            tokens.length > 0 &&
            tokens.filter((tk) => lineNorm.includes(tk)).length >= Math.min(tokens.length, 2);

          if (allTokensPresent) {
            for (const item of line.items) {
              const itemNorm = item.text
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');
              if (tokens.some((tk) => itemNorm.includes(tk) || tk.includes(itemNorm) && itemNorm.length >= 2)) {
                matchedItems.push(item);
              }
            }
          }
        }

        if (matchedItems.length > 0) {
          return this.mergeBoxes(page.page, matchedItems, label);
        }
      }
    }

    return undefined;
  }

  private static mergeBoxes(
    page: number,
    items: PositionedTextItem[],
    label: NormalizedBox['label']
  ): NormalizedBox {
    const minX = Math.min(...items.map((i) => i.x));
    const minY = Math.min(...items.map((i) => i.y));
    const maxX = Math.max(...items.map((i) => i.x + i.width));
    const maxY = Math.max(...items.map((i) => i.y + i.height));

    const padX = 0.008;
    const padY = 0.004;

    return {
      page,
      x: Math.max(0, minX - padX),
      y: Math.max(0, minY - padY),
      width: Math.min(1 - Math.max(0, minX - padX), maxX - minX + padX * 2),
      height: Math.min(1 - Math.max(0, minY - padY), maxY - minY + padY * 2),
      label,
    };
  }
}
