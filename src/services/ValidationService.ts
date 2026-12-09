import type {
  ActiveDossier,
  DocumentPayload,
  LanguageCode,
  SignedDocumentVerification,
} from '../types/bihotz';
import { DocumentService } from './DocumentService';

export interface PatientValidationResult {
  valid: boolean;
  nameError?: string;
  cicError?: string;
  entityBlocked: boolean;
}

export class ValidationService {
  /**
   * Validates patient fields before folder creation.
   * Preserves CIC strictly as string (never parsed as integer).
   */
  static validatePatientFields(
    nombreApellidos: string,
    cic: string,
    isBihotzEntity: boolean,
    nonBihotzOverrideConfirmed: boolean
  ): PatientValidationResult {
    const trimmedName = nombreApellidos.trim();
    const trimmedCic = cic.trim();

    let nameError: string | undefined;
    let cicError: string | undefined;

    if (!trimmedName) {
      nameError = 'Introduce el nombre y apellidos del paciente.';
    } else if (trimmedName.split(/\s+/).length < 2) {
      nameError = 'Escribe el nombre completo junto con los apellidos.';
    }

    if (!trimmedCic) {
      cicError = 'No hemos podido identificar el CIC. Escríbelo manualmente.';
    } else if (!/^[0-9]{4,15}$/.test(trimmedCic)) {
      cicError = 'El CIC debe contener únicamente dígitos (conservando los ceros iniciales).';
    }

    const entityBlocked = !isBihotzEntity && !nonBihotzOverrideConfirmed;

    return {
      valid: !nameError && !cicError && !entityBlocked,
      nameError,
      cicError,
      entityBlocked,
    };
  }

  /**
   * Normalizes strings for identity comparison (accents & spacing insensitive).
   */
  static normalizeNameForComparison(name: string): string {
    return name
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static areNamesEquivalent(a: string, b: string): boolean {
    const normA = this.normalizeNameForComparison(a);
    const normB = this.normalizeNameForComparison(b);
    if (!normA || !normB) return false;
    if (normA === normB) return true;

    // Check token overlap (>= 75% of tokens match) to tolerate minor OCR/middle-name differences
    const tokensA = normA.split(' ').filter((t) => t.length > 1);
    const tokensB = normB.split(' ').filter((t) => t.length > 1);
    if (tokensA.length === 0 || tokensB.length === 0) return false;

    const matches = tokensA.filter((t) => tokensB.includes(t)).length;
    const ratio = matches / Math.max(tokensA.length, tokensB.length);
    return ratio >= 0.75;
  }

  /**
   * Verifies that a received signed PDF corresponds to the active dossier.
   * Explicitly separates:
   * 1) Document received
   * 2) Patient / CIC correspondence
   * 3) Cryptographic electronic signature validation (never falsely claimed!)
   */
  static async verifySignedDocument(
    signedDoc: DocumentPayload,
    dossier: ActiveDossier,
    language: LanguageCode
  ): Promise<SignedDocumentVerification> {
    const extracted = await DocumentService.analyzeDocument(signedDoc, language, () => {});

    const expectedCic = dossier.confirmedCic.trim();
    const expectedName = dossier.confirmedNombreApellidos.trim();

    const extractedCic = extracted.cic.trim();
    const extractedName = extracted.nombreApellidos.trim();

    const cicMatches = Boolean(extractedCic) && extractedCic === expectedCic;
    const nameMatches =
      Boolean(extractedName) && this.areNamesEquivalent(extractedName, expectedName);

    const discrepancies: string[] = [];

    if (!extractedCic) {
      discrepancies.push(
        'No se ha podido leer el número CIC dentro del PDF firmado. Comprueba visualmente ambos documentos antes de continuar.'
      );
    } else if (!cicMatches) {
      discrepancies.push(
        `El archivo seleccionado no corresponde al paciente actual (CIC esperado: ${expectedCic}; CIC detectado en el documento recibido: ${extractedCic}).`
      );
    }

    if (extractedName && !nameMatches) {
      discrepancies.push(
        `El nombre detectado en el documento recibido (${extractedName}) no coincide con el expediente activo (${expectedName}).`
      );
    }

    // Check whether the raw PDF bytes contain a standard PDF /ByteRange or /Sig dictionary marker.
    // Even if present, browser cannot cryptographically validate corporate X.509 certificate chains,
    // so electronicSignatureValidated MUST remain false!
    const hasPdfSigStructure = this.detectRawPdfSignatureDictionary(signedDoc.bytes);

    const matchesCurrentPatient = cicMatches && (!extractedName || nameMatches);

    return {
      received: true,
      matchesCurrentPatient,
      extractedCic,
      extractedName,
      cicMatches,
      nameMatches,
      electronicSignatureValidated: false, // Never claim validated without real PKI/trust-store verification
      signatureValidationNote: hasPdfSigStructure
        ? 'Se detecta estructura de firma en el PDF, pero la validación criptográfica de certificados requiere un validador corporativo autorizado.'
        : 'La validación técnica de la firma electrónica no se ejecuta en el navegador. Comprueba visualmente que el documento recibido es la copia firmada.',
      discrepancies,
      method: extracted.method,
    };
  }

  private static detectRawPdfSignatureDictionary(bytes: Uint8Array): boolean {
    try {
      // Inspect trailing & header regions quickly as Latin-1
      const maxCheck = Math.min(bytes.length, 65536);
      const tail = bytes.slice(Math.max(0, bytes.length - maxCheck));
      const text = new TextDecoder('latin1').decode(tail);
      return text.includes('/Type /Sig') || text.includes('/ByteRange');
    } catch {
      return false;
    }
  }
}
