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
    const candidates = new Set<string>();
    for (const m of text.matchAll(/(?:Nombre[ \t]+y[ \t]+apellidos?|Izen[ \t-]+abizenak)[ \t]*:?[ \t]*([^\n]*)/gi)) {
      const raw = m[1].split(/\b(?:CIC|C\.I\.C\.?|TIS|Fecha|N\.?A\.?S\.?S\.?|Tel[eé]fono)\b/i)[0].trim();
      if (!raw || /[0-9?]/.test(raw)) continue;
      const value = this.cleanPatientName(raw);
      if (value) candidates.add(value);
    }
    if (candidates.size !== 1) return { value: '', status: candidates.size ? 'review_needed' : 'not_found' };
    const value = [...candidates][0];
    return { value, status: value.split(/\s+/).length < 2 ? 'review_needed' : 'identified',
      box: this.findHighlightBox(pages, value, 'name') };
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
    // A CIC candidate must be bounded by its own label and the next field/end of line.
    // Never skip arbitrary words (in particular TIS) to reach a number.
    const labels = /\bC\.?[ \t]*I\.?[ \t]*C\b\.?[ \t]*[:\-–]?[ \t]*/gi;
    const candidates = new Map<string, { raw: string; ambiguous: boolean }>();
    for (const match of text.matchAll(labels)) {
      const after = text.slice(match.index! + match[0].length);
      // Permit a value on the immediately following line, but not another field.
      const line = after.replace(/^\n[ \t]*/, '').split('\n')[0];
      const field = line.split(/\b(?:T\.?[ \t]*I\.?[ \t]*S\.?|Fecha|N\.?A\.?S\.?S\.?|Tel[eé]fono|CIC)\b/i)[0].trim();
      if (!/^[0-9OoIl][0-9OoIl \t-]{2,21}[0-9OoIl]$/.test(field)) continue;
      const digits = field.replace(/[Oo]/g, '0').replace(/[Il]/g, '1').replace(/[^0-9]/g, '');
      if (digits.length < 4 || digits.length > 15) continue;
      const ambiguous = /[OoIl]/.test(field) || digits.length < 6 || digits.length > 12;
      candidates.set(digits, { raw: field, ambiguous: ambiguous || Boolean(candidates.get(digits)?.ambiguous) });
    }
    if (candidates.size !== 1) return { value: '', status: candidates.size > 1 ? 'review_needed' : 'not_found' };
    const [value, candidate] = [...candidates.entries()][0];
    return { value, status: candidate.ambiguous ? 'review_needed' : 'identified',
      box: this.findHighlightBox(pages, candidate.raw, 'cic', value) };
  }

  private static extractDerivationEntity(
    text: string,
    pages: ExtractedPageContent[]
  ): { value: string; isBihotz: boolean; status: FieldRecognitionStatus; box?: NormalizedBox } {
    // Only the explicit referral field is authoritative, never notes or the footer.
    const matches = [...text.matchAll(/(?:Entidad[ \t]+de[ \t]+derivaci[oó]n|Deribazio[\s-]+erakundea)[ \t]*:?[ \t]*(?:\n[ \t]*)?([^\n]{1,160})/gi)];
    const values = [...new Set(matches.map(m => m[1].trim().replace(/^[-–•]\s*/, '')))];
    if (values.length !== 1) return { value: '', isBihotz: false, status: values.length ? 'review_needed' : 'not_found' };
    const value = values[0];
    const isBihotz = /^Bihotz(?:[\s.,–-]|$)/i.test(value) && !/\b(?:no|excepto|distint[oa])\b/i.test(value);
    return { value, isBihotz, status: isBihotz ? 'identified' : 'review_needed',
      box: this.findHighlightBox(pages, value, 'entity') };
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
