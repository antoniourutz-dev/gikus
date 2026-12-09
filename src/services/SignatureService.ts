import type { AppConfiguration, SignatureStatus } from '../types/bihotz';

export interface SignaturePlatformInfo {
  url: string;
  modality: AppConfiguration['signature']['modality'];
  isRealCorporateApiConnected: boolean;
  guidanceText: string;
}

/**
 * Independent SignatureService prepared for future corporate signature platform integration.
 * Strictly forbids simulating fake cryptographic digital signatures or capturing user passwords/PINs.
 */
export class SignatureService {
  static getPlatformInfo(config: AppConfiguration): SignaturePlatformInfo {
    const isAssisted = config.signature.modality === 'assisted';
    return {
      url: config.signature.platformUrl,
      modality: config.signature.modality,
      isRealCorporateApiConnected: false,
      guidanceText: isAssisted
        ? 'Modalidad de firma asistida: abre la plataforma autorizada, sube el PDF preparado, completa tu firma personal habitual y vuelve con el PDF firmado.'
        : 'Modalidad automatizada pendiente de autorización técnica e integración oficial con la API de la plataforma de firma corporativa.',
    };
  }

  static getAllowedTransitions(current: SignatureStatus): SignatureStatus[] {
    switch (current) {
      case 'prepared':
        return ['sent', 'pending', 'issue'];
      case 'sent':
        return ['pending', 'received', 'issue'];
      case 'pending':
        return ['received', 'issue'];
      case 'issue':
        return ['sent', 'pending', 'received'];
      case 'received':
        return ['received'];
    }
  }
}
