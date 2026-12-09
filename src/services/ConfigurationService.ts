import type {
  AppConfiguration,
  ConfigValidationCheck,
  FolderAuthorizationState,
} from '../types/bihotz';

const STORAGE_KEY = 'bihotz_assistant_config_v1';

export const DEFAULT_CONFIGURATION: AppConfiguration = {
  folders: {
    patientsRoot: 'C:\\BIHOTZ\\Pacientes',
    dailyRegister: 'C:\\BIHOTZ\\Registro_Diario',
    generalArchive: 'C:\\BIHOTZ\\Archivo_General',
    downloads: 'C:\\Users\\Administracion\\Downloads',
    tempPending: 'C:\\BIHOTZ\\Temporal_Pendientes',
  },
  naming: {
    patientFolderTemplate: '{CIC} - {NOMBRE_APELLIDOS}',
    dailyFolderTemplate: 'BIHOTZ {FECHA}',
    originalPdfTemplate: 'BIHOTZ CIC {CIC}.pdf',
    signedPdfTemplate: 'BIHOTZ CIC {CIC} FIRMADO.pdf',
    dateFormat: 'DD-MM-YYYY',
    dailyDateSource: 'archive',
  },
  signature: {
    platformUrl: 'https://firma-corporativa.ejemplo.local/portafirmas',
    modality: 'assisted',
    autoDetectDownloads: true,
    recoveryInstruction:
      'Tras completar la firma en la plataforma autorizada, descarga el PDF firmado y selecciónalo en el asistente.',
  },
  email: {
    outlookIntegrationEnabled: false,
    subjectKeywords: 'BIHOTZ, derivación, volante, rehabilitación cardiaca',
    senderFilter: '',
    manualImportFallback: true,
  },
  preferences: {
    language: 'es',
    textSize: 'normal',
    requireConfirmationOnStepChange: true,
    highContrast: false,
    reducedMotion: false,
  },
};

export class ConfigurationService {
  static load(): AppConfiguration {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_CONFIGURATION);
      const parsed = JSON.parse(raw) as Partial<AppConfiguration>;
      return {
        folders: { ...DEFAULT_CONFIGURATION.folders, ...(parsed.folders ?? {}) },
        naming: { ...DEFAULT_CONFIGURATION.naming, ...(parsed.naming ?? {}) },
        signature: { ...DEFAULT_CONFIGURATION.signature, ...(parsed.signature ?? {}) },
        email: { ...DEFAULT_CONFIGURATION.email, ...(parsed.email ?? {}) },
        preferences: { ...DEFAULT_CONFIGURATION.preferences, ...(parsed.preferences ?? {}) },
      };
    } catch {
      return structuredClone(DEFAULT_CONFIGURATION);
    }
  }

  static save(config: AppConfiguration): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  static reset(): AppConfiguration {
    const fresh = structuredClone(DEFAULT_CONFIGURATION);
    this.save(fresh);
    return fresh;
  }

  static validate(
    config: AppConfiguration,
    authorizations: FolderAuthorizationState,
    isDemoMode: boolean
  ): ConfigValidationCheck[] {
    const checks: ConfigValidationCheck[] = [];

    // 1. Naming templates
    const templatesValid =
      config.naming.patientFolderTemplate.includes('{CIC}') &&
      config.naming.originalPdfTemplate.includes('{CIC}') &&
      config.naming.signedPdfTemplate.includes('{CIC}');

    checks.push({
      id: 'naming_templates',
      label: 'Plantillas de nomenclatura',
      status: templatesValid ? 'ok' : 'warning',
      detail: templatesValid
        ? 'Las plantillas incluyen {CIC} y generan nombres compatibles con Windows.'
        : 'Se recomienda incluir {CIC} en todas las plantillas para evitar duplicidades.',
    });

    // 2. Folder destinations
    const fsApiSupported = typeof window !== 'undefined' && ('showDirectoryPicker' in window || 'gikusDesktop' in window);
    const allThreeAuthorized =
      authorizations.patientsRoot &&
      authorizations.dailyRegister &&
      authorizations.generalArchive;

    if (isDemoMode) {
      checks.push({
        id: 'folders_demo',
        label: 'Carpetas de archivo (3 destinos)',
        status: 'ok',
        detail:
          'Modo demostración activo: se utiliza el adaptador aislado en memoria del navegador.',
      });
    } else if (allThreeAuthorized) {
      checks.push({
        id: 'folders_real',
        label: 'Carpetas locales autorizadas (3 destinos)',
        status: 'ok',
        detail:
          'Acceso real autorizado mediante File System Access API para Pacientes, Registro diario y Archivo general.',
      });
    } else if (fsApiSupported) {
      checks.push({
        id: 'folders_partial',
        label: 'Carpetas locales (File System Access API)',
        status: 'warning',
        detail:
          'Falta vincular alguna carpeta local en este navegador. Puedes autorizarlas en esta pestaña o usar la versión de escritorio Electron.',
      });
    } else {
      checks.push({
        id: 'folders_unsupported',
        label: 'Acceso directo a carpetas del disco',
        status: 'pending_integration',
        detail:
          'Este navegador no expone acceso directo al sistema de archivos. Se utilizará descarga asistida o la aplicación de escritorio Electron.',
      });
    }

    // 3. Signature URL
    let validUrl = false;
    try {
      const parsed = new URL(config.signature.platformUrl);
      validUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      validUrl = false;
    }

    checks.push({
      id: 'signature_platform',
      label: 'Plataforma de firma',
      status: validUrl ? 'ok' : 'warning',
      detail: validUrl
        ? `Dirección configurada en modalidad ${config.signature.modality === 'assisted' ? 'firma asistida' : 'automatizada (pendiente de API)'}.`
        : 'La dirección web de la plataforma de firma no tiene un formato válido.',
    });

    // 4. Outlook integration
    checks.push({
      id: 'email_integration',
      label: 'Integración con correo corporativo (Outlook)',
      status: 'pending_integration',
      detail:
        'Módulo preparado para puente local en escritorio. Mientras tanto, utiliza la importación manual o el botón Abrir correo electrónico.',
    });

    return checks;
  }
}
