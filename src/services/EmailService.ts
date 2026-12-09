import type { AppConfiguration } from '../types/bihotz';

export interface EmailIntegrationStatus {
  connected: boolean;
  mode: 'pending_desktop_bridge' | 'demo_inbox';
  message: string;
}

export interface DemoEmailAttachment {
  id: string;
  sender: string;
  subject: string;
  receivedTime: string;
  attachmentName: string;
  scenarioId: string;
}

export const DEMO_EMAIL_INBOX: DemoEmailAttachment[] = [
  {
    id: 'mail_1',
    sender: 'centro.salud.prueba@ejemplo.local',
    subject: 'Derivación BIHOTZ — Volante rehabilitación cardiaca',
    receivedTime: 'Hoy, 09:14',
    attachmentName: 'Derivacion_BIHOTZ_Digital_Demo.pdf',
    scenarioId: 'digital_standard',
  },
  {
    id: 'mail_2',
    sender: 'admision.ambulatorio@ejemplo.local',
    subject: 'Volante escaneado derivación cardiología BIHOTZ',
    receivedTime: 'Hoy, 09:42',
    attachmentName: 'Volante_Escaneado_OCR_Demo.pdf',
    scenarioId: 'scanned_ocr',
  },
  {
    id: 'mail_3',
    sender: 'derivaciones.prueba@ejemplo.local',
    subject: 'Informe derivación externa (comprobar destino)',
    receivedTime: 'Hoy, 10:05',
    attachmentName: 'Derivacion_Otra_Entidad_Demo.pdf',
    scenarioId: 'other_entity',
  },
];

/**
 * Independent EmailService prepared for future local Outlook / MAPI / Microsoft Graph integration.
 * Never stores corporate email passwords or transmits patient data externally.
 */
export class EmailService {
  static getStatus(config: AppConfiguration, isDemoMode: boolean): EmailIntegrationStatus {
    if (isDemoMode) {
      return {
        connected: false,
        mode: 'demo_inbox',
        message:
          'Bandeja de demostración activa con correos ficticios para probar la importación directa de adjuntos.',
      };
    }

    return {
      connected: false,
      mode: 'pending_desktop_bridge',
      message: config.email.outlookIntegrationEnabled
        ? 'Integración con Outlook pendiente del puente local de escritorio (Electron / Windows).'
        : 'Integración automática con Outlook desactivada. Puedes abrir tu correo corporativo y arrastrar el PDF aquí.',
    };
  }
}
