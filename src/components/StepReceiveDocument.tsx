import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  FlaskConical,
  FolderOpen,
  FolderPlus,
  Loader2,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AnalysisProgress, AppConfiguration } from '../types/bihotz';
import type { Translations } from '../i18n/translations';
import { DEMO_SCENARIOS } from '../services/DemoGeneratorService';
import { DEMO_EMAIL_INBOX, EmailService } from '../services/EmailService';
import { NamingService } from '../services/NamingService';

interface DailyFolderStatus {
  folderName: string;
  fullPath: string;
  alreadyExisted: boolean;
  storageAdapter: 'file_system_api' | 'demo_sandbox';
}

interface StepReceiveDocumentProps {
  isAnalyzing: boolean;
  analysisProgress: AnalysisProgress | null;
  errorMessage: string | null;
  isDemoMode: boolean;
  config: AppConfiguration;
  todayFolderStatus: DailyFolderStatus | null;
  onCreateTodayFolder: () => void;
  onOpenTodayFolder: () => void;
  onAbandonAnalysis: () => void;
  onSelectFile: (file: File) => void;
  onSelectDemoScenario: (scenarioId: string) => void;
  onError: (msg: string) => void;
  t: Translations;
}

export function StepReceiveDocument({
  isAnalyzing,
  analysisProgress,
  errorMessage,
  isDemoMode,
  config,
  todayFolderStatus,
  onCreateTodayFolder,
  onOpenTodayFolder,
  onAbandonAnalysis,
  onSelectFile,
  onSelectDemoScenario,
  onError,
  t,
}: StepReceiveDocumentProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showEmailPanel, setShowEmailPanel] = useState(false);

  const emailStatus = EmailService.getStatus(config, isDemoMode);
  const todayBihotzFolderName = NamingService.buildTodayBihotzFolderName();

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (fileList.length > 1) {
      onError(t.receive.singleFileError);
      return;
    }
    const file = fileList[0];
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onError(t.receive.onlyPdfError);
      return;
    }
    onSelectFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isAnalyzing) return;
    handleFiles(e.dataTransfer.files);
  };

  if (isAnalyzing) {
    const steps = [
      t.receive.analyzingSteps.reading,
      t.receive.analyzingSteps.identifyingPatient,
      t.receive.analyzingSteps.locatingCic,
      t.receive.analyzingSteps.checkingEntity,
    ];
    const activeIdx = analysisProgress?.stepIndex ?? 0;

    return (
      <div className="max-w-[760px] mx-auto py-16 px-6">
        <div className="bg-white border border-[#DCE4E7] rounded-xl p-10 text-center">
          <div className="w-14 h-14 mx-auto mb-6 rounded-full bg-[#EFF7F7] text-[#0F5E63] flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
          <h1 className="text-[24px] font-semibold text-[#111D21] mb-2">
            {analysisProgress?.message ?? t.receive.analyzingSteps.reading}
          </h1>
          <p className="text-[15px] text-[#5B6E75] mb-8">
            {analysisProgress?.method === 'local_ocr'
              ? 'Documento escaneado detectado. Ejecutando reconocimiento óptico local en tu equipo.'
              : 'Analizando el documento de forma local sin salir de este equipo.'}
          </p>

          {/* Progress Bar */}
          <div className="w-full h-2.5 bg-[#EAF0F2] rounded-full overflow-hidden mb-8">
            <div
              className="h-full bg-[#0F5E63] transition-all duration-300"
              style={{ width: `${Math.max(12, analysisProgress?.percent ?? 18)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-[560px] mx-auto">
            {steps.map((label, idx) => {
              const isDone = idx < activeIdx;
              const isCurrent = idx === activeIdx;
              return (
                <div
                  key={label}
                  className={`px-4 py-3 rounded-lg border text-[14px] ${
                    isDone
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] font-medium'
                      : isCurrent
                      ? 'bg-[#EFF7F7] border-[#B2D7D8] text-[#0F5E63] font-semibold'
                      : 'bg-[#F8FAFB] border-[#E6ECEE] text-[#647880]'
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>

          <div className="mt-8">
            <button
              type="button"
              onClick={onAbandonAnalysis}
              className="h-10 px-5 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[14px] font-medium"
            >
              Abandonar proceso
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[920px] mx-auto py-10 px-6">
      {/* Main Title & Guided Instruction */}
      <div className="text-center mb-8">
        <h1 className="text-[32px] font-bold tracking-tight text-[#111D21] mb-2.5 [text-wrap:balance]">
          {t.receive.title}
        </h1>
        <p className="text-[16px] text-[#4B5E65] max-w-[600px] mx-auto">
          {t.receive.subtitle}
        </p>
      </div>

      {/* Inline Error Alert if any */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3 text-[#991B1B]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#DC2626]" />
          <p className="text-[15px] font-medium">{errorMessage}</p>
        </div>
      )}

      {/* Primary Dropzone Surface */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`bg-white border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
          isDragging
            ? 'border-[#0F5E63] bg-[#EFF7F7]'
            : 'border-[#C2D1D6] hover:border-[#0F5E63]/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="w-16 h-16 mx-auto mb-5 rounded-xl bg-[#EFF7F7] text-[#0F5E63] flex items-center justify-center">
          <FileUp className="w-8 h-8" strokeWidth={1.75} />
        </div>

        <h2 className="text-[20px] font-semibold text-[#111D21] mb-2">
          {t.receive.dropzoneTitle}
        </h2>
        <p className="text-[14px] text-[#5B6E75] mb-8">{t.receive.dropzoneHint}</p>

        {/* Primary Action + Secondary Email Action */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-13 px-8 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-5 h-5" />
            <span>{t.receive.selectDocument}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEmailPanel((prev) => !prev)}
            className="h-13 px-6 rounded-lg bg-white hover:bg-[#F3F7F8] text-[#23373E] border border-[#CBD5DA] text-[15px] font-medium inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-5 h-5 text-[#0F5E63]" />
            <span>{t.receive.openEmail}</span>
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-[#EDF2F4] flex items-center justify-center gap-2 text-[13px] text-[#5B6E75]">
          <ShieldCheck className="w-4 h-4 text-[#0F5E63] shrink-0" />
          <span>
            Procesamiento estrictamente local · Ningún documento ni dato de paciente se envía fuera de este equipo
          </span>
        </div>
      </div>

      {/* Quick Action: Create / Open Today's BIHOTZ DD-MM-AAAA Folder */}
      <div className="mt-6 bg-white border border-[#DCE4E7] rounded-xl px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <p className="text-[15px] font-semibold text-[#111D21]">
            Carpeta diaria del día en curso
          </p>
          {todayFolderStatus ? (
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">
                {todayFolderStatus.alreadyExisted
                  ? 'Carpeta diaria lista (ya existía):'
                  : 'Carpeta diaria creada correctamente:'}
              </span>
              <span className="font-mono font-semibold text-[#111D21]">
                {todayFolderStatus.folderName}
              </span>
            </div>
          ) : (
            <p className="text-[13px] text-[#5B6E75]">
              Prepara la carpeta de hoy con la nomenclatura{' '}
              <span className="font-mono font-semibold text-[#111D21]">
                {todayBihotzFolderName}
              </span>
              .
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCreateTodayFolder}
            className="h-10 px-4 rounded-lg border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[13px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Crear carpeta {todayBihotzFolderName}</span>
          </button>

          {todayFolderStatus && (
            <button
              type="button"
              onClick={onOpenTodayFolder}
              className="h-10 px-4 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[13px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Abrir carpeta</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Corporate Email / Outlook Assistant Panel */}
      {showEmailPanel && (
        <div className="mt-6 bg-white border border-[#DCE4E7] rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h3 className="text-[16px] font-semibold text-[#111D21]">
                Correo electrónico corporativo (Outlook)
              </h3>
              <p className="text-[14px] text-[#5B6E75] mt-1">{emailStatus.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowEmailPanel(false)}
              className="p-1.5 rounded-md text-[#5B6E75] hover:bg-[#F1F5F7]"
              aria-label="Cerrar panel de correo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isDemoMode ? (
            <div className="space-y-2.5">
              <p className="text-[13px] font-medium text-[#92400E]">
                Bandeja de demostración · Haz clic en un adjunto ficticio para importarlo directamente:
              </p>
              <div className="divide-y divide-[#E6ECEE] border border-[#DCE4E7] rounded-lg overflow-hidden">
                {DEMO_EMAIL_INBOX.map((mail) => (
                  <div
                    key={mail.id}
                    className="px-4 py-3 bg-white hover:bg-[#F8FAFB] flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#111D21] truncate">
                        {mail.subject}
                      </p>
                      <p className="text-[13px] text-[#5B6E75] truncate">
                        {mail.sender} · {mail.receivedTime} · {mail.attachmentName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectDemoScenario(mail.scenarioId)}
                      className="h-9 px-4 rounded-md bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[13px] font-medium whitespace-nowrap shrink-0"
                    >
                      Importar adjunto
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-[#F8FAFB] border border-[#E6ECEE]">
              <p className="text-[14px] text-[#334850]">
                {t.receive.outlookReadyNote} Puedes abrir tu cliente de correo local, guardar el PDF adjunto y seleccionarlo arriba.
              </p>
              <a
                href="mailto:"
                className="h-10 px-4 rounded-lg border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[14px] font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Mail className="w-4 h-4" />
                <span>Abrir aplicación de correo</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Synthetic Demo Scenarios Drawer (visible cleanly when Demo Mode is active) */}
      {isDemoMode && (
        <div className="mt-8 bg-[#FFFDF7] border border-[#F5D08A] rounded-xl p-6">
          <div className="flex items-center gap-2.5 mb-1.5">
            <FlaskConical className="w-5 h-5 text-[#B45309]" />
            <h3 className="text-[17px] font-semibold text-[#78350F]">
              {t.receive.demoDrawerTitle}
            </h3>
          </div>
          <p className="text-[14px] text-[#92400E] mb-5">{t.receive.demoDrawerSubtitle}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEMO_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                onClick={() => onSelectDemoScenario(scenario.id)}
                className="text-left p-4 rounded-lg bg-white border border-[#EBD5A7] hover:border-[#B45309] hover:bg-[#FFFBEB] transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="text-[15px] font-semibold text-[#111D21]">{scenario.title}</p>
                  <p className="text-[13px] font-mono text-[#4B5E65] mt-0.5">
                    {scenario.description}
                  </p>
                </div>
                <p className="text-[13px] text-[#5B6E75]">{scenario.expectedBehavior}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
