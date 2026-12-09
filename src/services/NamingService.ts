import type { AppConfiguration, DailyDateSource } from '../types/bihotz';

export interface NamingVariables {
  cic: string;
  nombreApellidos: string;
  date?: Date;
  expediente?: string;
  tipo?: string;
}

const WINDOWS_INVALID_CHARS = /[<>:"/\\|?*\x00-\x1f]/g;
const WINDOWS_RESERVED_NAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

export class NamingService {
  /**
   * Sanitizes a filename or folder name so it is strictly safe on Windows filesystems.
   */
  static sanitizeWindowsName(input: string): string {
    let cleaned = input
      .replace(WINDOWS_INVALID_CHARS, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[. ]+$/g, '');

    if (!cleaned) {
      return 'SIN_NOMBRE';
    }

    const baseWithoutExt = cleaned.replace(/\.[^.]+$/, '');
    if (WINDOWS_RESERVED_NAMES.test(baseWithoutExt)) {
      cleaned = `DOC_${cleaned}`;
    }

    // Keep reasonable Windows path segment length
    if (cleaned.length > 160) {
      cleaned = cleaned.slice(0, 160).trim();
    }

    return cleaned;
  }

  static formatDate(date: Date, format: AppConfiguration['naming']['dateFormat']): string {
    const year = String(date.getFullYear());
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    switch (format) {
      case 'DD-MM-YYYY':
        return `${day}-${month}-${year}`;
      case 'YYYYMMDD':
        return `${year}${month}${day}`;
      case 'YYYY-MM-DD':
      default:
        return `${year}-${month}-${day}`;
    }
  }

  static formatTime(date: Date): string {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}${mm}`;
  }

  static applyTemplate(
    template: string,
    vars: NamingVariables,
    dateFormat: AppConfiguration['naming']['dateFormat'] = 'YYYY-MM-DD',
    ensurePdfExtension = false
  ): string {
    const now = vars.date ?? new Date();
    const cicClean = vars.cic.trim(); // Preserves leading zeros!
    const nameClean = vars.nombreApellidos.trim().replace(/\s+/g, ' ').toUpperCase();

    const replacements: Record<string, string> = {
      '{CIC}': cicClean || 'SIN_CIC',
      '{NOMBRE_APELLIDOS}': nameClean || 'SIN_NOMBRE',
      '{FECHA}': this.formatDate(now, dateFormat),
      '{HORA}': this.formatTime(now),
      '{EXPEDIENTE}': vars.expediente ?? 'EXP-001',
      '{TIPO}': vars.tipo ?? 'VOLANTE_BIHOTZ',
    };

    let result = template;
    for (const [token, value] of Object.entries(replacements)) {
      result = result.split(token).join(value);
    }

    result = this.sanitizeWindowsName(result);

    if (ensurePdfExtension && !result.toLowerCase().endsWith('.pdf')) {
      result = `${result}.pdf`;
    }

    return result;
  }

  static buildPatientFolderName(
    config: AppConfiguration,
    vars: NamingVariables
  ): string {
    return this.applyTemplate(
      config.naming.patientFolderTemplate,
      vars,
      config.naming.dateFormat,
      false
    );
  }

  static buildOriginalPdfName(
    config: AppConfiguration,
    vars: NamingVariables
  ): string {
    return this.applyTemplate(
      config.naming.originalPdfTemplate,
      { ...vars, tipo: 'ORIGINAL' },
      config.naming.dateFormat,
      true
    );
  }

  static buildSignedPdfName(
    config: AppConfiguration,
    vars: NamingVariables
  ): string {
    return this.applyTemplate(
      config.naming.signedPdfTemplate,
      { ...vars, tipo: 'FIRMADO' },
      config.naming.dateFormat,
      true
    );
  }

  static buildDailyFolderName(
    config: AppConfiguration,
    dates: { receivedAt?: string; signedAt?: string; archivedAt?: string }
  ): string {
    const source: DailyDateSource = config.naming.dailyDateSource;
    let rawDate: string | undefined;

    if (source === 'reception') rawDate = dates.receivedAt;
    else if (source === 'signature') rawDate = dates.signedAt ?? dates.receivedAt;
    else rawDate = dates.archivedAt ?? new Date().toISOString();

    const parsed = rawDate ? new Date(rawDate) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    const formattedDate = this.formatDate(safeDate, config.naming.dateFormat);
    const template = config.naming.dailyFolderTemplate || 'BIHOTZ {FECHA}';
    return this.sanitizeWindowsName(template.split('{FECHA}').join(formattedDate));
  }

  static buildTodayBihotzFolderName(date: Date = new Date()): string {
    const formatted = this.formatDate(date, 'DD-MM-YYYY');
    return `BIHOTZ ${formatted}`;
  }

  static buildSamplePreview(config: AppConfiguration) {
    const sampleDate = new Date();
    const vars: NamingVariables = {
      cic: '000123456',
      nombreApellidos: 'ANA MARTÍNEZ GARCÍA',
      date: sampleDate,
      expediente: 'BHZ-2026-0042',
      tipo: 'DERIVACION',
    };

    return {
      patientFolder: this.buildPatientFolderName(config, vars),
      originalPdf: this.buildOriginalPdfName(config, vars),
      signedPdf: this.buildSignedPdfName(config, vars),
      dailyFolder: this.buildDailyFolderName(config, {
        receivedAt: sampleDate.toISOString(),
        signedAt: sampleDate.toISOString(),
        archivedAt: sampleDate.toISOString(),
      }),
    };
  }
}
