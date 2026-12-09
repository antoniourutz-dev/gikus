import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ActiveDossier, DemoScenario } from '../types/bihotz';

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'digital_standard',
    title: 'Volante digital estándar',
    description: 'ANA MARTÍNEZ GARCÍA · CIC 000123456 · BIHOTZ',
    expectedBehavior: 'Extracción directa rápida con resaltado sobre el PDF y detección de carpeta existente.',
    category: 'digital',
  },
  {
    id: 'scanned_ocr',
    title: 'Documento escaneado (OCR local)',
    description: 'JON ETXEBARRIA URRUTIA · CIC 004892103 · Escaneo inclinado',
    expectedBehavior: 'Sin capa de texto: activa automáticamente Tesseract.js local en el navegador.',
    category: 'ocr',
  },
  {
    id: 'leading_zeros',
    title: 'CIC con ceros iniciales y nombre compuesto',
    description: 'MARÍA DEL CARMEN LÓPEZ DE LA FUENTE · CIC 000007419',
    expectedBehavior: 'Conserva todos los ceros iniciales del CIC y acentos en nombres compuestos.',
    category: 'zeros',
  },
  {
    id: 'unreadable_fields',
    title: 'Documento con campos ilegibles',
    description: 'MIKEL ZUBIZARRETA OLAZABAL · CIC borroso/ilegible',
    expectedBehavior: 'No inventa el CIC: solicita introducción manual al personal administrativo.',
    category: 'unreadable',
  },
  {
    id: 'other_entity',
    title: 'Entidad distinta a BIHOTZ',
    description: 'ELENA RUIZ DE ARBULO · Derivado a Clínica Oftalmológica Miramar',
    expectedBehavior: 'Detiene la preparación automática y exige confirmación expresa.',
    category: 'other_entity',
  },
];

interface SyntheticReferralSpec {
  centerName: string;
  patientName: string;
  cic: string;
  tis: string;
  birthDate: string;
  nass: string;
  phone: string;
  entityLine: string;
  reasonLine: string;
  signedBadge?: boolean;
  fileName: string;
}

const SCENARIO_SPECS: Record<string, SyntheticReferralSpec> = {
  digital_standard: {
    centerName: 'Centro de Salud Demo Norte (Documento Sintético)',
    patientName: 'ANA MARTÍNEZ GARCÍA',
    cic: '000123456',
    tis: '991827364',
    birthDate: '01/01/1970 (Ficticio)',
    nass: '00/00000000/00',
    phone: '000 000 000',
    entityLine: 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
    reasonLine: 'Valoración programada de rehabilitación cardiaca (texto de prueba sintético).',
    fileName: 'Volante_Demo_Digital_000123456.pdf',
  },
  scanned_ocr: {
    centerName: 'Centro de Salud Demo Oeste (Escaneo Sintético)',
    patientName: 'JON ETXEBARRIA URRUTIA',
    cic: '004892103',
    tis: '882736451',
    birthDate: '02/02/1968 (Ficticio)',
    nass: '00/00000000/01',
    phone: '000 000 001',
    entityLine: 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
    reasonLine: 'Derivación escaneada de prueba para reconocimiento OCR local.',
    fileName: 'Volante_Demo_Escaneado_OCR.pdf',
  },
  leading_zeros: {
    centerName: 'Ambulatorio Demo Centro (Documento Sintético)',
    patientName: 'MARÍA DEL CARMEN LÓPEZ DE LA FUENTE',
    cic: '000007419',
    tis: '771625349',
    birthDate: '03/03/1975 (Ficticio)',
    nass: '00/00000000/02',
    phone: '000 000 002',
    entityLine: 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
    reasonLine: 'Prueba de conservación estricta de ceros iniciales en CIC y acentos.',
    fileName: 'Volante_Demo_Ceros_000007419.pdf',
  },
  unreadable_fields: {
    centerName: 'Centro de Salud Demo Sur (Escaneo Degradado)',
    patientName: 'MIKEL ZUBIZARRETA OLAZABAL',
    cic: 'ILLEGIBLE',
    tis: '665544332',
    birthDate: '04/04/1964 (Ficticio)',
    nass: '00/00000000/03',
    phone: '000 000 003',
    entityLine: 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
    reasonLine: 'Escaneo sintético con mancha de tóner sobre el campo CIC.',
    fileName: 'Volante_Demo_Ilegible.pdf',
  },
  other_entity: {
    centerName: 'Centro de Salud Demo Este (Documento Sintético)',
    patientName: 'ELENA RUIZ DE ARBULO',
    cic: '008312450',
    tis: '554433221',
    birthDate: '05/05/1980 (Ficticio)',
    nass: '00/00000000/04',
    phone: '000 000 004',
    entityLine: 'Clínica Oftalmológica Miramar — Unidad Externa',
    reasonLine: 'Derivación sintética a entidad distinta de BIHOTZ para validar el bloqueo preventivo.',
    fileName: 'Volante_Demo_Otra_Entidad.pdf',
  },
};

export class DemoGeneratorService {
  static async generateScenarioPdf(
    scenarioId: string
  ): Promise<{ bytes: Uint8Array; fileName: string }> {
    const spec = SCENARIO_SPECS[scenarioId] ?? SCENARIO_SPECS.digital_standard;

    if (scenarioId === 'scanned_ocr' || scenarioId === 'unreadable_fields') {
      const bytes = await this.buildScannedImagePdf(spec, scenarioId === 'unreadable_fields');
      return { bytes, fileName: spec.fileName };
    }

    const bytes = await this.buildDigitalTextPdf(spec);
    return { bytes, fileName: spec.fileName };
  }

  /**
   * Generates a synthetic signed PDF for Step 3 testing:
   * - matching=true: uses active dossier's confirmed patient & CIC with a visual signed stamp
   * - matching=false: uses a completely different fictitious patient to verify discrepancy blocking!
   */
  static async generateSignedDemoPdf(
    dossier: ActiveDossier,
    matching: boolean
  ): Promise<{ bytes: Uint8Array; fileName: string }> {
    const spec: SyntheticReferralSpec = matching
      ? {
          centerName: 'Centro de Salud Demo (Copia Firmada Sintética)',
          patientName: dossier.confirmedNombreApellidos,
          cic: dossier.confirmedCic,
          tis: '991827364',
          birthDate: '01/01/1970 (Ficticio)',
          nass: '00/00000000/00',
          phone: '000 000 000',
          entityLine:
            dossier.confirmedEntidad ||
            'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
          reasonLine:
            'Copia sintética devuelta tras el paso por la plataforma de firma (uso exclusivo en demostración).',
          signedBadge: true,
          fileName: `Descarga_Firmada_${dossier.confirmedCic}.pdf`,
        }
      : {
          centerName: 'Centro de Salud Demo (Otro Paciente Sintético)',
          patientName: 'CARLOS FERNÁNDEZ VERA',
          cic: '009998877',
          tis: '112233445',
          birthDate: '09/09/1959 (Ficticio)',
          nass: '00/00000000/99',
          phone: '000 000 099',
          entityLine: 'Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',
          reasonLine:
            'Documento sintético correspondiente a OTRO paciente para verificar el rechazo automático.',
          signedBadge: true,
          fileName: 'Descarga_Otro_Paciente_009998877.pdf',
        };

    const bytes = await this.buildDigitalTextPdf(spec);
    return { bytes, fileName: spec.fileName };
  }

  /**
   * Builds a genuine multi-section digital PDF with real extractable text via pdf-lib.
   */
  private static async buildDigitalTextPdf(spec: SyntheticReferralSpec): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const drawSafe = (
      text: string,
      x: number,
      y: number,
      size: number,
      bold = false,
      color = rgb(0.1, 0.14, 0.17)
    ) => {
      // StandardFonts.Helvetica supports WinAnsi encoding (includes ÁÉÍÓÚÜÑáéíóúüñ)
      page.drawText(text, {
        x,
        y,
        size,
        font: bold ? fontBold : fontRegular,
        color,
      });
    };

    // Synthetic watermark banner at top (clearly non-official & fictitious)
    page.drawRectangle({
      x: 42,
      y: 782,
      width: 511,
      height: 24,
      color: rgb(0.99, 0.95, 0.86),
      borderColor: rgb(0.85, 0.55, 0.1),
      borderWidth: 0.75,
    });
    drawSafe(
      'DOCUMENTO SINTÉTICO DE DEMOSTRACIÓN — DATOS FICTICIOS NO OFICIALES',
      78,
      790,
      9,
      true,
      rgb(0.6, 0.32, 0.02)
    );

    // Generic simulated healthcare referral header (NO official Osakidetza logo)
    drawSafe('SERVICIO SANITARIO — EJEMPLO ADMINISTRATIVO (DEMO)', 44, 750, 10, true, rgb(0.06, 0.37, 0.39));
    drawSafe(spec.centerName, 44, 734, 10, false, rgb(0.32, 0.38, 0.42));

    page.drawLine({
      start: { x: 44, y: 722 },
      end: { x: 551, y: 722 },
      thickness: 1.2,
      color: rgb(0.06, 0.37, 0.39),
    });

    // Main title
    drawSafe('INFORME DE DERIVACIÓN A ENTIDAD EXTERNA', 44, 694, 15, true, rgb(0.07, 0.12, 0.15));
    drawSafe('Fecha de emisión: 09/12/2026', 420, 696, 9, false, rgb(0.35, 0.4, 0.44));

    // Section 1: Datos del paciente
    page.drawRectangle({
      x: 44,
      y: 530,
      width: 507,
      height: 142,
      color: rgb(0.975, 0.985, 0.988),
      borderColor: rgb(0.82, 0.87, 0.89),
      borderWidth: 1,
    });

    drawSafe('DATOS DEL PACIENTE', 58, 650, 11, true, rgb(0.06, 0.37, 0.39));

    drawSafe('Nombre y apellidos:', 58, 622, 10, true);
    drawSafe(spec.patientName, 178, 622, 11, false);

    drawSafe('CIC:', 58, 596, 10, true);
    drawSafe(spec.cic, 92, 596, 11, true, rgb(0.05, 0.25, 0.28));

    drawSafe('TIS:', 280, 596, 10, true);
    drawSafe(spec.tis, 312, 596, 10, false, rgb(0.35, 0.4, 0.44));

    drawSafe('Fecha de nacimiento:', 58, 570, 9.5, true, rgb(0.35, 0.4, 0.44));
    drawSafe(spec.birthDate, 175, 570, 9.5, false, rgb(0.35, 0.4, 0.44));

    drawSafe('N.A.S.S.:', 310, 570, 9.5, true, rgb(0.35, 0.4, 0.44));
    drawSafe(spec.nass, 365, 570, 9.5, false, rgb(0.35, 0.4, 0.44));

    drawSafe('Teléfono:', 58, 546, 9.5, true, rgb(0.35, 0.4, 0.44));
    drawSafe(spec.phone, 115, 546, 9.5, false, rgb(0.35, 0.4, 0.44));

    // Section 2: Entidad de derivación
    page.drawRectangle({
      x: 44,
      y: 422,
      width: 507,
      height: 86,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.82, 0.87, 0.89),
      borderWidth: 1,
    });

    drawSafe('ENTIDAD DE DERIVACIÓN', 58, 486, 11, true, rgb(0.06, 0.37, 0.39));
    drawSafe(spec.entityLine, 58, 460, 12, true, rgb(0.08, 0.14, 0.18));
    drawSafe('Modalidad: Derivación administrativa externa (ejemplo sintético)', 58, 438, 9.5, false, rgb(0.4, 0.45, 0.49));

    // Section 3: Non-clinical placeholder block
    drawSafe('OBSERVACIONES ADMINISTRATIVAS (TEXTO FICTICIO)', 44, 386, 10, true, rgb(0.3, 0.36, 0.4));
    drawSafe(spec.reasonLine, 44, 366, 10, false, rgb(0.25, 0.3, 0.34));
    drawSafe(
      'Nota: El asistente BIHOTZ ignora intencionadamente datos clínicos, teléfonos, TIS y N.A.S.S.',
      44,
      344,
      9,
      false,
      rgb(0.42, 0.47, 0.5)
    );

    // Optional visual signature stamp for Step 3 signed demo copy
    if (spec.signedBadge) {
      page.drawRectangle({
        x: 315,
        y: 165,
        width: 236,
        height: 82,
        color: rgb(0.94, 0.99, 0.96),
        borderColor: rgb(0.1, 0.5, 0.25),
        borderWidth: 1.5,
      });
      drawSafe('SELLO VISUAL DE DEMOSTRACIÓN', 330, 226, 9.5, true, rgb(0.08, 0.45, 0.22));
      drawSafe('Documento marcado como firmado (prueba)', 330, 208, 8.5, false, rgb(0.15, 0.35, 0.22));
      drawSafe('Fecha: 09/12/2026 10:15', 330, 192, 8.5, false, rgb(0.15, 0.35, 0.22));
      drawSafe('No constituye firma electrónica PKI real', 330, 176, 8, false, rgb(0.35, 0.45, 0.38));
    }

    drawSafe(
      'Página 1 de 1 — Generado localmente en el navegador para pruebas de BIHOTZ',
      44,
      54,
      8.5,
      false,
      rgb(0.48, 0.52, 0.56)
    );

    return pdfDoc.save();
  }

  /**
   * Renders a referral onto an HTML5 Canvas with realistic subtle scan rotation and paper grain,
   * then embeds ONLY the raster PNG image into a PDF (ZERO embedded text layer) so that
   * PDF.js finds 0 text and triggers REAL Tesseract.js local OCR!
   */
  private static async buildScannedImagePdf(
    spec: SyntheticReferralSpec,
    obscureCic: boolean
  ): Promise<Uint8Array> {
    const canvas = document.createElement('canvas');
    canvas.width = 1240;
    canvas.height = 1754;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return this.buildDigitalTextPdf(spec);
    }

    // Soft scanned paper background
    ctx.fillStyle = '#F6F7F5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle scanner tilt (~0.75 degrees) to verify OCR handles slightly tilted documents
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((0.65 * Math.PI) / 180);
    ctx.translate(-canvas.width / 2, -canvas.height / 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(40, 40, canvas.width - 80, canvas.height - 80);

    // Synthetic notice banner
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(90, 88, 1060, 48);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 88, 1060, 48);
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('DOCUMENTO ESCANEADO SINTÉTICO — SOLO PARA PRUEBAS OCR LOCAL', 145, 119);

    // Header
    ctx.fillStyle = '#0F5E63';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('SERVICIO SANITARIO — EJEMPLO ESCANEADO', 90, 195);
    ctx.fillStyle = '#475569';
    ctx.font = '22px sans-serif';
    ctx.fillText(spec.centerName, 90, 230);

    ctx.strokeStyle = '#0F5E63';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(90, 255);
    ctx.lineTo(1150, 255);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('INFORME DE DERIVACIÓN A ENTIDAD EXTERNA', 90, 325);

    // Patient box
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 375, 1060, 310);

    ctx.fillStyle = '#0F5E63';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText('DATOS DEL PACIENTE', 120, 425);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Nombre y apellidos:', 120, 488);
    ctx.font = '28px sans-serif';
    ctx.fillText(spec.patientName, 405, 488);

    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('CIC:', 120, 552);

    if (obscureCic) {
      // Simulate severe scan smudge / toner blot over CIC so OCR cannot read it
      ctx.fillStyle = '#334155';
      ctx.fillRect(195, 522, 230, 40);
      ctx.fillStyle = '#64748B';
      for (let i = 0; i < 45; i++) {
        ctx.fillRect(190 + (i * 5) % 240, 520 + ((i * 13) % 44), 14, 8);
      }
      ctx.fillStyle = '#111827';
    } else {
      ctx.font = 'bold 30px monospace';
      ctx.fillText(spec.cic, 200, 552);
    }

    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('TIS:', 610, 552);
    ctx.font = '26px monospace';
    ctx.fillText(spec.tis, 685, 552);

    ctx.fillStyle = '#475569';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Fecha de nacimiento: ${spec.birthDate}`, 120, 610);
    ctx.fillText(`Teléfono: ${spec.phone}`, 120, 650);

    // Entity box
    ctx.strokeStyle = '#94A3B8';
    ctx.strokeRect(90, 735, 1060, 190);
    ctx.fillStyle = '#0F5E63';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText('ENTIDAD DE DERIVACIÓN', 120, 785);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(spec.entityLine, 120, 845);

    ctx.fillStyle = '#475569';
    ctx.font = '21px sans-serif';
    ctx.fillText(spec.reasonLine, 90, 1010);

    ctx.restore();

    // Very light paper speckle for authentic scanned feel without degrading clean OCR text
    ctx.fillStyle = 'rgba(15, 23, 42, 0.05)';
    for (let i = 0; i < 320; i++) {
      const rx = (i * 97) % canvas.width;
      const ry = (i * 173) % canvas.height;
      ctx.fillRect(rx, ry, 2, 2);
    }

    const dataUrl = canvas.toDataURL('image/png');
    const pngBytes = await fetch(dataUrl).then((r) => r.arrayBuffer());

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const embeddedPng = await pdfDoc.embedPng(pngBytes);
    page.drawImage(embeddedPng, {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });

    return pdfDoc.save();
  }
}
