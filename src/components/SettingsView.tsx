import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderCheck,
  FolderKey,
  Info,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type {
  AppConfiguration,
  ConfigValidationCheck,
  FolderAuthorizationState,
} from '../types/bihotz';
import type { Translations } from '../i18n/translations';
import { ConfigurationService } from '../services/ConfigurationService';
import {
  FileSystemService,
  type AuthorizedFolderKey,
} from '../services/FileSystemService';
import { NamingService } from '../services/NamingService';

interface SettingsViewProps {
  config: AppConfiguration;
  isDemoMode: boolean;
  onUpdateConfig: (next: AppConfiguration) => void;
  t: Translations;
}

type SettingsTab = 'folders' | 'naming' | 'signature' | 'email' | 'preferences';

const AVAILABLE_TOKENS = [
  '{CIC}',
  '{NOMBRE_APELLIDOS}',
  '{FECHA}',
  '{HORA}',
  '{EXPEDIENTE}',
  '{TIPO}',
];

export function SettingsView({
  config,
  isDemoMode,
  onUpdateConfig,
  t,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('folders');
  const [authorizations, setAuthorizations] = useState<FolderAuthorizationState>(
    FileSystemService.getAuthorizationState()
  );
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);
  const [validationResults, setValidationResults] = useState<ConfigValidationCheck[] | null>(
    null
  );

  const samplePreview = NamingService.buildSamplePreview(config);
  const fsSupported = FileSystemService.isFileSystemApiSupported();

  const updateSection = <K extends keyof AppConfiguration>(
    section: K,
    patch: Partial<AppConfiguration[K]>
  ) => {
    const next: AppConfiguration = {
      ...config,
      [section]: {
        ...config[section],
        ...patch,
      },
    };
    onUpdateConfig(next);
  };

  const handleAuthorizeFolder = async (key: AuthorizedFolderKey) => {
    setAuthFeedback(null);
    const res = await FileSystemService.authorizeDirectory(key);
    setAuthorizations(FileSystemService.getAuthorizationState());
    if (res.ok && res.folderName) {
      if ('gikusDesktop' in window) updateSection('folders', { [key]: res.folderName });
      setAuthFeedback(`Carpeta "${res.folderName}" autorizada correctamente en esta sesión.`);
    } else if (res.error) {
      setAuthFeedback(res.error);
    }
  };

  const handleRunCheck = () => {
    const currentAuth = FileSystemService.getAuthorizationState();
    setAuthorizations(currentAuth);
    const checks = ConfigurationService.validate(config, currentAuth, isDemoMode);
    setValidationResults(checks);
  };

  const handleResetDefaults = () => {
    const fresh = ConfigurationService.reset();
    onUpdateConfig(fresh);
    setValidationResults(null);
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'folders', label: t.settings.tabs.folders },
    { id: 'naming', label: t.settings.tabs.naming },
    { id: 'signature', label: t.settings.tabs.signature },
    { id: 'email', label: t.settings.tabs.email },
    { id: 'preferences', label: t.settings.tabs.preferences },
  ];

  const folderFields: Array<{
    key: AuthorizedFolderKey;
    label: string;
    helper: string;
  }> = [
    {
      key: 'patientsRoot',
      label: 'Directorio raíz de pacientes',
      helper: 'Donde se crea o reutiliza la carpeta individual de cada paciente.',
    },
    {
      key: 'dailyRegister',
      label: 'Directorio de registro diario',
      helper: 'Donde se crea automáticamente la carpeta con la fecha de tramitación.',
    },
    {
      key: 'generalArchive',
      label: 'Directorio de archivo general',
      helper: 'Tercer destino donde se archiva una copia íntegra del volante firmado.',
    },
    {
      key: 'downloads',
      label: 'Directorio de descargas',
      helper: 'Utilizado para localizar documentos firmados descargados desde la plataforma.',
    },
    {
      key: 'tempPending',
      label: 'Directorio temporal autorizado para pendientes',
      helper: 'Ubicación controlada para expedientes pausados pendientes de firma.',
    },
  ];

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#111D21]">
            {t.settings.title}
          </h1>
          <p className="text-[15px] text-[#5B6E75] mt-1">{t.settings.subtitle}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="h-10 px-4 rounded-lg border border-[#CBD5DA] bg-white hover:bg-[#F3F7F8] text-[#334850] text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restablecer</span>
          </button>
          <button
            type="button"
            onClick={handleRunCheck}
            className="h-10 px-5 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t.settings.checkConfig}</span>
          </button>
        </div>
      </div>

      {/* Validation Check Results Panel */}
      {validationResults && (
        <div className="bg-white border border-[#DCE4E7] rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[16px] font-semibold text-[#111D21]">
              Resultado de la comprobación
            </h2>
            <button
              type="button"
              onClick={() => setValidationResults(null)}
              className="text-[13px] font-medium text-[#0F5E63] hover:underline"
            >
              Ocultar
            </button>
          </div>
          <div className="divide-y divide-[#EDF2F4]">
            {validationResults.map((item) => (
              <div key={item.id} className="py-3 flex items-start gap-3">
                {item.status === 'ok' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                ) : item.status === 'warning' ? (
                  <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-[#0F5E63] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-[14px] font-semibold text-[#111D21]">{item.label}</p>
                  <p className="text-[13px] text-[#5B6E75] mt-0.5">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Clean Tab Strip */}
      <div className="flex items-center gap-1 p-1 bg-[#EBF1F3] rounded-lg overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`h-10 px-4 rounded-md text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-[#111D21] shadow-xs'
                : 'text-[#4B5E65] hover:text-[#111D21]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content Panel */}
      <div className="bg-white border border-[#DCE4E7] rounded-xl p-8">
        {/* TAB 1: CARPETAS */}
        {activeTab === 'folders' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-[18px] font-semibold text-[#111D21]">
                Rutas de carpetas autorizadas
              </h2>
              <p className="text-[14px] text-[#5B6E75] mt-1">
                Define las rutas de Windows o red corporativa. En versión web compatible, puedes vincular carpetas reales mediante File System Access API.
              </p>
            </div>

            {authFeedback && (
              <div className="p-4 rounded-lg bg-[#EFF7F7] border border-[#B2D7D8] text-[14px] text-[#0B4A4E]">
                {authFeedback}
              </div>
            )}

            <div className="space-y-5">
              {folderFields.map((field) => {
                const isAuthorized = authorizations[field.key];
                const folderName = FileSystemService.getAuthorizedFolderName(field.key);

                return (
                  <div
                    key={field.key}
                    className="pb-5 border-b border-[#EDF2F4] last:border-b-0 last:pb-0 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label
                        htmlFor={`folder-${field.key}`}
                        className="text-[14px] font-semibold text-[#111D21]"
                      >
                        {field.label}
                      </label>
                      <span className="text-[13px] font-medium">
                        {isAuthorized ? (
                          <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                            <FolderCheck className="w-4 h-4" />
                            <span>Vinculada localmente ({folderName})</span>
                          </span>
                        ) : (
                          <span className="text-[#647880]">
                            Ruta de referencia (escritorio / demo)
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        id={`folder-${field.key}`}
                        type="text"
                        value={config.folders[field.key]}
                        onChange={(e) =>
                          updateSection('folders', { [field.key]: e.target.value })
                        }
                        className="flex-1 h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px] text-[#111D21]"
                      />
                      {fsSupported && (
                        <button
                          type="button"
                          onClick={() => void handleAuthorizeFolder(field.key)}
                          className="h-11 px-4 rounded-lg border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[13px] font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                        >
                          <FolderKey className="w-4 h-4" />
                          <span>{isAuthorized ? 'Cambiar carpeta' : 'Autorizar carpeta'}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[13px] text-[#5B6E75]">{field.helper}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: NOMENCLATURA */}
        {activeTab === 'naming' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <h2 className="text-[18px] font-semibold text-[#111D21]">
                  Plantillas de nomenclatura
                </h2>
                <p className="text-[14px] text-[#5B6E75] mt-1">
                  Variables disponibles:{' '}
                  <span className="font-mono text-[13px] text-[#0F5E63]">
                    {AVAILABLE_TOKENS.join(' · ')}
                  </span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Plantilla de carpeta del paciente
                </label>
                <input
                  type="text"
                  value={config.naming.patientFolderTemplate}
                  onChange={(e) =>
                    updateSection('naming', { patientFolderTemplate: e.target.value })
                  }
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Plantilla de carpeta diaria (día en curso)
                </label>
                <input
                  type="text"
                  value={config.naming.dailyFolderTemplate}
                  onChange={(e) =>
                    updateSection('naming', { dailyFolderTemplate: e.target.value })
                  }
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px]"
                />
                <p className="text-[12px] text-[#5B6E75]">
                  Ejemplo recomendado: BIHOTZ {'{FECHA}'} con formato DD-MM-AAAA (BIHOTZ DD-MM-AAAA).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Plantilla del PDF original
                </label>
                <input
                  type="text"
                  value={config.naming.originalPdfTemplate}
                  onChange={(e) =>
                    updateSection('naming', { originalPdfTemplate: e.target.value })
                  }
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Plantilla del PDF firmado
                </label>
                <input
                  type="text"
                  value={config.naming.signedPdfTemplate}
                  onChange={(e) =>
                    updateSection('naming', { signedPdfTemplate: e.target.value })
                  }
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[14px] font-semibold text-[#111D21]">
                    Formato de fecha
                  </label>
                  <select
                    value={config.naming.dateFormat}
                    onChange={(e) =>
                      updateSection('naming', {
                        dateFormat: e.target.value as AppConfiguration['naming']['dateFormat'],
                      })
                    }
                    className="w-full h-11 px-3 rounded-lg border border-[#C2D1D6] bg-white text-[14px]"
                  >
                    <option value="YYYY-MM-DD">AAAA-MM-DD (2026-12-09)</option>
                    <option value="DD-MM-YYYY">DD-MM-AAAA (09-12-2026)</option>
                    <option value="YYYYMMDD">AAAAMMDD (20261209)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[14px] font-semibold text-[#111D21]">
                    Fecha para la carpeta diaria
                  </label>
                  <select
                    value={config.naming.dailyDateSource}
                    onChange={(e) =>
                      updateSection('naming', {
                        dailyDateSource:
                          e.target.value as AppConfiguration['naming']['dailyDateSource'],
                      })
                    }
                    className="w-full h-11 px-3 rounded-lg border border-[#C2D1D6] bg-white text-[14px]"
                  >
                    <option value="archive">Fecha de archivado</option>
                    <option value="signature">Fecha de firma</option>
                    <option value="reception">Fecha de recepción</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Live Preview with Fictitious Data */}
            <div className="lg:col-span-5 bg-[#F8FAFB] border border-[#DCE4E7] rounded-xl p-6 space-y-4 self-start">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111D21]">
                  Previsualización con datos ficticios
                </h3>
                <p className="text-[13px] text-[#5B6E75] mt-0.5">
                  CIC 000123456 · ANA MARTÍNEZ GARCÍA · 2026-12-09
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#E6ECEE] text-[13px]">
                <div>
                  <span className="text-[#5B6E75] block">Carpeta del paciente</span>
                  <span className="font-mono font-medium text-[#111D21] break-all">
                    {samplePreview.patientFolder}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B6E75] block">PDF original preparado</span>
                  <span className="font-mono font-medium text-[#111D21] break-all">
                    {samplePreview.originalPdf}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B6E75] block">PDF firmado archivado</span>
                  <span className="font-mono font-medium text-[#111D21] break-all">
                    {samplePreview.signedPdf}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B6E75] block">Carpeta diaria</span>
                  <span className="font-mono font-medium text-[#111D21]">
                    {samplePreview.dailyFolder}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FIRMA */}
        {activeTab === 'signature' && (
          <div className="max-w-[720px] space-y-6">
            <div>
              <h2 className="text-[18px] font-semibold text-[#111D21]">
                Plataforma de firma corporativa
              </h2>
              <p className="text-[14px] text-[#5B6E75] mt-1">
                La aplicación nunca almacena contraseñas, PIN ni certificados personales de firma.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-[#111D21]">
                Dirección web (URL) de la plataforma de firma
              </label>
              <input
                type="url"
                value={config.signature.platformUrl}
                onChange={(e) =>
                  updateSection('signature', { platformUrl: e.target.value })
                }
                className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] font-mono text-[14px]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[14px] font-semibold text-[#111D21]">
                Modalidad de firma
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => updateSection('signature', { modality: 'assisted' })}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    config.signature.modality === 'assisted'
                      ? 'border-[#0F5E63] bg-[#EFF7F7]'
                      : 'border-[#DCE4E7] bg-white hover:bg-[#F8FAFB]'
                  }`}
                >
                  <p className="text-[14px] font-semibold text-[#111D21]">Firma asistida</p>
                  <p className="text-[13px] text-[#5B6E75] mt-1">
                    Abre la plataforma autorizada y te guía para recuperar el PDF firmado.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => updateSection('signature', { modality: 'automated_future' })}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    config.signature.modality === 'automated_future'
                      ? 'border-[#0F5E63] bg-[#EFF7F7]'
                      : 'border-[#DCE4E7] bg-white hover:bg-[#F8FAFB]'
                  }`}
                >
                  <p className="text-[14px] font-semibold text-[#111D21]">
                    Firma automatizada (futura API)
                  </p>
                  <p className="text-[13px] text-[#5B6E75] mt-1">
                    Preparada para futura integración autorizada con API corporativa.
                  </p>
                </button>
              </div>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.signature.autoDetectDownloads}
                onChange={(e) =>
                  updateSection('signature', { autoDetectDownloads: e.target.checked })
                }
                className="mt-1 w-4 h-4 accent-[#0F5E63]"
              />
              <span className="text-[14px] text-[#23373E]">
                Permitir la búsqueda asistida de PDFs firmados en la carpeta de Descargas cuando esté autorizada.
              </span>
            </label>
          </div>
        )}

        {/* TAB 4: CORREO ELECTRÓNICO */}
        {activeTab === 'email' && (
          <div className="max-w-[720px] space-y-6">
            <div>
              <h2 className="text-[18px] font-semibold text-[#111D21]">
                Integración con correo electrónico corporativo
              </h2>
              <p className="text-[14px] text-[#5B6E75] mt-1">
                Configuración preparada para el conector local de Outlook en la futura versión de escritorio (Electron / Windows).
              </p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.email.outlookIntegrationEnabled}
                onChange={(e) =>
                  updateSection('email', { outlookIntegrationEnabled: e.target.checked })
                }
                className="mt-1 w-4 h-4 accent-[#0F5E63]"
              />
              <div>
                <p className="text-[14px] font-semibold text-[#111D21]">
                  Preparar importación directa desde Outlook local
                </p>
                <p className="text-[13px] text-[#5B6E75]">
                  Requiere permiso del departamento informático y conector local instalado en el equipo.
                </p>
              </div>
            </label>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-[#111D21]">
                Palabras clave para identificar correos BIHOTZ
              </label>
              <input
                type="text"
                value={config.email.subjectKeywords}
                onChange={(e) =>
                  updateSection('email', { subjectKeywords: e.target.value })
                }
                className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-[#111D21]">
                Filtro opcional de remitente o dominio
              </label>
              <input
                type="text"
                value={config.email.senderFilter}
                placeholder="Ej. derivaciones@..."
                onChange={(e) =>
                  updateSection('email', { senderFilter: e.target.value })
                }
                className="w-full h-11 px-3.5 rounded-lg border border-[#C2D1D6] text-[14px]"
              />
            </div>
          </div>
        )}

        {/* TAB 5: PREFERENCIAS */}
        {activeTab === 'preferences' && (
          <div className="max-w-[720px] space-y-6">
            <div>
              <h2 className="text-[18px] font-semibold text-[#111D21]">
                Idioma y accesibilidad
              </h2>
              <p className="text-[14px] text-[#5B6E75] mt-1">
                Adapta la interfaz a tu preferencia lingüística y comodidad de lectura.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Idioma de la aplicación
                </label>
                <select
                  value={config.preferences.language}
                  onChange={(e) =>
                    updateSection('preferences', {
                      language: e.target.value as AppConfiguration['preferences']['language'],
                    })
                  }
                  className="w-full h-11 px-3 rounded-lg border border-[#C2D1D6] bg-white text-[14px]"
                >
                  <option value="es">Castellano</option>
                  <option value="eu">Euskera</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#111D21]">
                  Tamaño del texto
                </label>
                <select
                  value={config.preferences.textSize}
                  onChange={(e) =>
                    updateSection('preferences', {
                      textSize: e.target.value as AppConfiguration['preferences']['textSize'],
                    })
                  }
                  className="w-full h-11 px-3 rounded-lg border border-[#C2D1D6] bg-white text-[14px]"
                >
                  <option value="normal">Estándar (recomendado)</option>
                  <option value="large">Grande (mayor legibilidad)</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.preferences.requireConfirmationOnStepChange}
                  onChange={(e) =>
                    updateSection('preferences', {
                      requireConfirmationOnStepChange: e.target.checked,
                    })
                  }
                  className="mt-1 w-4 h-4 accent-[#0F5E63]"
                />
                <span className="text-[14px] text-[#23373E]">
                  Solicitar confirmación antes de descartar un expediente en curso.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.preferences.highContrast}
                  onChange={(e) =>
                    updateSection('preferences', { highContrast: e.target.checked })
                  }
                  className="mt-1 w-4 h-4 accent-[#0F5E63]"
                />
                <span className="text-[14px] text-[#23373E]">
                  Aumentar el contraste visual de fondos y textos.
                </span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
