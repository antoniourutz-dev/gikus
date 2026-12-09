import type {
  ActiveDossier,
  DocumentPayload,
  LanguageCode,
  SignedDocumentVerification,
} from '../types/bihotz';
import type { PatientExtractionResult } from '../types/bihotz';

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
   * Normalizes strings for identity comparison (case and spacing insensitive; preserves accents).
   */
  static normalizeNameForComparison(name: string): string {
    return name
      .toUpperCase()
      .normalize('NFC')
      .replace(/[^\p{L}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static areNamesEquivalent(a: string, b: string): boolean {
    const normA = this.normalizeNameForComparison(a);
    const normB = this.normalizeNameForComparison(b);
    if (!normA || !normB) return false;
    return normA === normB;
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
    const { DocumentService } = await import('./DocumentService');
    const extracted = await DocumentService.analyzeDocument(signedDoc, language, () => {});
    return this.assessSignedDocument(signedDoc, dossier, extracted);
  }

  static assessSignedDocument(signedDoc: DocumentPayload, dossier: ActiveDossier, extracted: PatientExtractionResult): SignedDocumentVerification {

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

    if (!extractedName) discrepancies.push('No se ha podido identificar el nombre del paciente en la copia recibida.');
    const matchesCurrentPatient = cicMatches && nameMatches &&
      extracted.cicStatus === 'identified' && extracted.nameStatus === 'identified' &&
      extracted.isBihotzEntity && extracted.entityStatus === 'identified';
    if (!matchesCurrentPatient && discrepancies.length === 0) discrepancies.push('La identidad o la entidad de derivación no se han podido comprobar sin ambigüedad.');
    const original = dossier.originalDocument;
    const different = Boolean(original && original.sha256 !== signedDoc.sha256);
    // A conservative candidate: only an incremental update preserving the original bytes.
    // Marker detection is NOT cryptographic validation; a corporate verifier is still required.
    const demoCandidate = dossier.isDemoMode && Boolean(original?.isSyntheticDemo) && signedDoc.isSyntheticDemo;
    const signatureCandidate = different && (demoCandidate ||
      (!dossier.isDemoMode && !signedDoc.isSyntheticDemo && Boolean(original) &&
        this.detectIncrementalSignature(original!.bytes, signedDoc.bytes)));
    if (!signatureCandidate) discrepancies.push('El PDF no es una copia firmada admisible del documento original. Selecciona la descarga correcta.');

    return {
      received: true,
      matchesCurrentPatient,
      signatureCandidate,
      confirmedByOperator: false,
      extractedCic,
      extractedName,
      cicMatches,
      nameMatches,
      electronicSignatureValidated: false, // Never claim validated without real PKI/trust-store verification
      signatureValidationNote: demoCandidate
        ? 'Firma simulada exclusivamente para demostración.'
        : signatureCandidate
          ? 'Se detecta una estructura de firma incremental; no equivale a validación criptográfica. Comprueba el resultado en el validador corporativo.'
          : 'No se ha identificado una copia firmada compatible del original. No se permite archivar.',
      discrepancies,
      method: extracted.method,
    };
  }

  static detectIncrementalSignature(original: Uint8Array, candidate: Uint8Array): boolean {
    if (candidate.length <= original.length || !original.every((byte, i) => candidate[i] === byte)) return false;
    const appended = new TextDecoder('latin1').decode(candidate.subarray(original.length));
    // Require a signature dictionary containing a byte range that covers the complete file
    // except the signature contents. This is only structural detection.
    if (!/\/Type\s*\/Sig\b/.test(appended) || !/\/Contents\s*<[^>]+>/.test(appended)) return false;
    for (const match of appended.matchAll(/\/ByteRange\s*\[\s*0\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)) {
      const [first, second, length] = match.slice(1).map(Number);
      if ([first, second, length].every(Number.isSafeInteger) && first >= original.length && second > first && length > 0 && second + length === candidate.length) return true;
    }
    return false;
  }

  static canArchive(dossier: ActiveDossier): boolean {
    const v = dossier.signedVerification;
    return Boolean(dossier.originalDocument && dossier.signedDocument &&
      dossier.originalDocument.sha256 !== dossier.signedDocument.sha256 &&
      v?.matchesCurrentPatient && v.signatureCandidate &&
      (dossier.isDemoMode ? dossier.originalDocument.isSyntheticDemo && dossier.signedDocument.isSyntheticDemo : v.confirmedByOperator === true));
  }
}
