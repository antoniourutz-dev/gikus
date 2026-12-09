import { useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileUp,
  FlaskConical,
  FolderCheck,
  FolderOpen,
  Loader2,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  SplitSquareHorizontal,
  XCircle,
} from 'lucide-react';
import type {
  ActiveDossier,
  AppConfiguration,
  SignatureStatus,
} from '../types/bihotz';
import type { Translations } from '../i18n/translations';
import { FileSystemService } from '../services/FileSystemService';
import { SignatureService } from '../services/SignatureService';
import { PdfViewer } from './PdfViewer';

interface StepSignatureManagementProps {
  dossier: ActiveDossier;
  config: AppConfiguration;
  isVerifyingSigned: boolean;
  errorMessage: string | null;
  onUpdateSignatureStatus: (status: SignatureStatus) => void;
  onUploadSignedFile: (file: File) => void;
  onLoadDemoSignedPdf: (matching: boolean) => void;
  onOpenPatientFolder: () => void;
  onProceedToArchive: (confirmed: boolean) => void;
  onSaveAndPause: () => void;
  onAbandonDossier: () => void;
  t: Translations;
}

export function StepSignatureManagement({
  dossier,
  config,
  isVerifyingSigned,
  errorMessage,
  onUpdateSignatureStatus,
  onUploadSignedFile,
  onLoadDemoSignedPdf,
  onOpenPatientFolder,
  onProceedToArchive,
  onSaveAndPause,
  onAbandonDossier,
  t,
}: StepSignatureManagementProps) {
  const signedInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [confirmedHash, setConfirmedHash] = useState<string | null>(null);
  const [detectedDownloads, setDetectedDownloads] = useState<
    Array<{ name: string; lastModified: number; file: File }>
  >([]);
  const [scanningDownloads, setScanningDownloads] = useState(false);

  const platformInfo = SignatureService.getPlatformInfo(config);
  const authState = FileSystemService.getAuthorizationState();
  const verification = dossier.signedVerification;

  const handleSignedFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      return;
    }
    setConfirmedHash(null);
    onUploadSignedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleSignedFiles(e.dataTransfer.files);
  };

  const handleDownloadOriginalCopy = () => {
    if (!dossier.originalDocument) return;
    FileSystemService.downloadPdfLocally(
      dossier.originalDocument.bytes,
      dossier.preparedOriginalFileName
    );
  };

  const handleScanDownloads = async () => {
    setScanningDownloads(true);
    try {
      const found = await FileSystemService.scanDownloadsForSignedPdf(dossier.confirmedCic);
      setDetectedDownloads(found);
    } finally {
      setScanningDownloads(false);
    }
  };

  const statusOptions: SignatureStatus[] = [
    'prepared',
    'sent',
    'pending',
    'received',
    'issue',
  ];

  const canArchive =
    Boolean(dossier.signedDocument) &&
    Boolean(verification?.received) &&
    Boolean(verification?.matchesCurrentPatient) && Boolean(verification?.signatureCandidate) && !isVerifyingSigned &&
    (dossier.isDemoMode || confirmedHash === dossier.signedDocument?.sha256);

  return (
    <div className="max-w-[1200px] mx-auto px-8 py-8 space-y-6">
      {/* Header & Folder Confirmation */}
      <div className="bg-white border border-[#DCE4E7] rounded-xl p-7">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2">
            <h1 className="text-[28px] font-bold tracking-tight text-[#111D21]">
              {t.signature.title}
            </h1>
            <p className="text-[15px] text-[#5B6E75] max-w-[680px]">
              {t.signature.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start">
            <button
              type="button"
              onClick={onSaveAndPause}
              className="h-10 px-4 rounded-lg border border-[#CBD5DA] bg-white hover:bg-[#F3F7F8] text-[#23373E] text-[14px] font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <PauseCircle className="w-4 h-4 text-[#0F5E63]" />
              <span>{t.signature.saveAndPause}</span>
            </button>
            <button
              type="button"
              onClick={onAbandonDossier}
              className="h-10 px-4 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[14px] font-medium whitespace-nowrap shrink-0"
            >
              Abandonar proceso
            </button>
          </div>
        </div>

        {/* Patient & Prepared File Summary Grid */}
        <div className="mt-6 pt-6 border-t border-[#E6ECEE] grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-[12px] font-medium text-[#5B6E75]">Paciente confirmado</p>
            <p className="text-[16px] font-semibold text-[#111D21] mt-0.5">
              {dossier.confirmedNombreApellidos}
            </p>
            <p className="text-[14px] font-mono font-medium text-[#0F5E63] tabular-nums mt-0.5">
              CIC {dossier.confirmedCic}
            </p>
          </div>

          <div>
            <p className="text-[12px] font-medium text-[#5B6E75]">PDF original preparado</p>
            <p className="text-[14px] font-mono font-medium text-[#111D21] mt-0.5 break-all">
              {dossier.preparedOriginalFileName}
            </p>
            <button
              type="button"
              onClick={handleDownloadOriginalCopy}
              className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0F5E63] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar copia para subir a firma</span>
            </button>
          </div>

          <div>
            <p className="text-[12px] font-medium text-[#5B6E75]">Estado de preparación</p>
            <div className="flex items-start gap-2 mt-1 text-[14px] font-medium text-[#15803D]">
              <FolderCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {dossier.folderReused
                  ? t.signature.folderReusedConfirm
                  : t.signature.folderCreatedConfirm}
              </span>
            </div>
            <p className="text-[12px] font-mono text-[#5B6E75] mt-1 break-all">
              {dossier.patientFolderName}
              {' · '}
              {dossier.originalStorageAdapter === 'file_system_api'
                ? 'Disco local autorizado'
                : 'Adaptador de demostración'}
            </p>
            <button
              type="button"
              onClick={onOpenPatientFolder}
              className="mt-2 h-8 px-3 rounded-md border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Abrir carpeta creada</span>
            </button>
          </div>
        </div>

        {/* Primary Signature Platform Action + Status Selector */}
        <div className="mt-6 pt-6 border-t border-[#E6ECEE] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={platformInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (dossier.signatureStatus === 'prepared') {
                    onUpdateSignatureStatus('sent');
                  }
                }}
                className="h-13 px-7 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-5 h-5" />
                <span>{t.signature.openPlatform}</span>
              </a>
              <span className="text-[13px] text-[#5B6E75]">
                Modalidad:{' '}
                <strong className="font-medium text-[#23373E]">
                  {platformInfo.modality === 'assisted'
                    ? 'Firma asistida'
                    : 'Automatizada (pendiente de API corporativa)'}
                </strong>
              </span>
            </div>
            <p className="text-[13px] text-[#5B6E75]">{platformInfo.guidanceText}</p>
          </div>

          {/* Interactive Signature Status Control */}
          <div className="space-y-1.5 shrink-0">
            <label
              htmlFor="signature-status-select"
              className="block text-[12px] font-medium text-[#5B6E75]"
            >
              {t.signature.statusLabel}
            </label>
            <select
              id="signature-status-select"
              value={dossier.signatureStatus}
              onChange={(e) => onUpdateSignatureStatus(e.target.value as SignatureStatus)}
              className="h-10 px-3 rounded-lg border border-[#C2D1D6] bg-white text-[14px] font-medium text-[#111D21]"
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {t.signature.statuses[st]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 2: Receive Signed PDF */}
      <div className="bg-white border border-[#DCE4E7] rounded-xl p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-semibold text-[#111D21]">
              {t.signature.receiveSignedTitle}
            </h2>
            <p className="text-[14px] text-[#5B6E75] mt-1">
              {t.signature.receiveSignedSubtitle}
            </p>
          </div>

          {!dossier.isDemoMode && authState.downloads && (
            <button
              type="button"
              onClick={() => void handleScanDownloads()}
              disabled={scanningDownloads}
              className="h-10 px-4 rounded-lg border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${scanningDownloads ? 'animate-spin' : ''}`} />
              <span>Buscar en Descargas</span>
            </button>
          )}
        </div>

        {/* Detected downloads if local Downloads folder is authorized */}
        {detectedDownloads.length > 0 && (
          <div className="p-4 rounded-lg bg-[#EFF7F7] border border-[#B2D7D8] space-y-2">
            <p className="text-[13px] font-semibold text-[#0F5E63]">
              Documentos PDF detectados en tu carpeta de Descargas:
            </p>
            <div className="space-y-1.5">
              {detectedDownloads.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-3 bg-white px-3 py-2 rounded-md border border-[#DCE4E7]"
                >
                  <span className="text-[13px] font-mono text-[#111D21] truncate">
                    {item.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUploadSignedFile(item.file)}
                    className="h-8 px-3 rounded-md bg-[#0F5E63] text-white text-[12px] font-medium whitespace-nowrap"
                  >
                    Seleccionar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[14px] text-[#991B1B] flex items-start gap-2.5"
          >
            <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#DC2626]" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Dropzone for Signed PDF */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
            isDragging
              ? 'border-[#0F5E63] bg-[#EFF7F7]'
              : 'border-[#C2D1D6] bg-[#FAFDFD]'
          }`}
        >
          <input
            ref={signedInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              handleSignedFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {isVerifyingSigned ? (
            <div className="py-4 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-[#0F5E63] animate-spin" />
              <p className="text-[15px] font-medium text-[#111D21]">
                Comprobando que el documento firmado corresponde a {dossier.confirmedNombreApellidos}…
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#EFF7F7] text-[#0F5E63] flex items-center justify-center">
                <FileUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[16px] font-semibold text-[#111D21]">
                  {t.signature.dropSignedHere}
                </p>
                <p className="text-[13px] text-[#5B6E75] mt-0.5">
                  No se modificará el contenido del PDF firmado. Se comprobará su correspondencia con el CIC{' '}
                  <span className="font-mono font-medium text-[#111D21]">
                    {dossier.confirmedCic}
                  </span>
                  .
                </p>
              </div>

              <button
                type="button"
                onClick={() => signedInputRef.current?.click()}
                className="h-11 px-6 rounded-lg bg-white border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>{t.signature.selectSignedPdf}</span>
              </button>
            </div>
          )}
        </div>

        {/* Demo Mode Helpers for Testing Matching vs Wrong-Patient Signed PDF */}
        {dossier.isDemoMode && (
          <div className="p-4 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <FlaskConical className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <p className="text-[14px] font-semibold text-[#78350F]">
                  Pruebas de recepción en modo demostración
                </p>
                <p className="text-[13px] text-[#92400E]">
                  Simula la llegada del PDF firmado correcto o comprueba el bloqueo ante un archivo de otro paciente.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onLoadDemoSignedPdf(true)}
                disabled={isVerifyingSigned}
                className="h-10 px-4 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[13px] font-semibold whitespace-nowrap"
              >
                Cargar PDF firmado correcto (demo)
              </button>
              <button
                type="button"
                onClick={() => onLoadDemoSignedPdf(false)}
                disabled={isVerifyingSigned}
                className="h-10 px-4 rounded-lg bg-white border border-[#DC2626] text-[#B91C1C] hover:bg-[#FEF2F2] text-[13px] font-medium whitespace-nowrap"
              >
                Probar PDF de otro paciente
              </button>
            </div>
          </div>
        )}

        {/* Verification Results Panel */}
        {dossier.signedDocument && verification && (
          <div className="pt-4 border-t border-[#E6ECEE] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#111D21]">
                {t.signature.verifyTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowCompare((prev) => !prev)}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5DA] bg-white hover:bg-[#F3F7F8] text-[#23373E] text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap self-start"
              >
                <SplitSquareHorizontal className="w-4 h-4 text-[#0F5E63]" />
                <span>
                  {showCompare ? 'Ocultar comparación' : t.signature.compareToggle}
                </span>
              </button>
            </div>

            {/* Three Explicit Separated Checks */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Check 1: Document Received */}
              <div className="p-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4]">
                <div className="flex items-center gap-2 text-[#15803D] font-semibold text-[14px]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.signature.checkReceived}</span>
                </div>
                <p className="text-[13px] font-mono text-[#14532D] mt-1.5 break-all">
                  {dossier.signedDocument.originalFileName}
                </p>
              </div>

              {/* Check 2: Patient Correspondence */}
              <div
                className={`p-4 rounded-lg border ${
                  verification.matchesCurrentPatient
                    ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                    : 'border-[#FECACA] bg-[#FEF2F2]'
                }`}
              >
                <div
                  className={`flex items-center gap-2 font-semibold text-[14px] ${
                    verification.matchesCurrentPatient
                      ? 'text-[#15803D]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  {verification.matchesCurrentPatient ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{t.signature.checkPatientMatch}</span>
                </div>
                <p
                  className={`text-[13px] mt-1.5 ${
                    verification.matchesCurrentPatient
                      ? 'text-[#14532D]'
                      : 'text-[#991B1B]'
                  }`}
                >
                  {verification.matchesCurrentPatient
                    ? `CIC ${verification.extractedCic} coincide con el expediente activo.`
                    : verification.discrepancies[0] ??
                      'El documento recibido no coincide con el paciente actual.'}
                </p>
              </div>

              {/* Check 3: Technical Electronic Signature Validation (Honest, never faked) */}
              <div className="p-4 rounded-lg border border-[#FCD34D] bg-[#FFFBEB]">
                <div className="flex items-center gap-2 text-[#92400E] font-semibold text-[14px]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{t.signature.checkElectronicSig}</span>
                </div>
                <p className="text-[13px] text-[#78350F] mt-1.5">
                  {verification.signatureValidationNote}
                </p>
              </div>
            </div>

            {/* Discrepancy Halt Alert */}
            {(!verification.matchesCurrentPatient || !verification.signatureCandidate) && (
              <div
                role="alert"
                className="p-4 rounded-lg bg-[#FEF2F2] border border-[#EF4444] flex items-start gap-3 text-[#991B1B]"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#DC2626]" />
                <div className="space-y-1">
                  <p className="text-[15px] font-semibold">
                    Archivado detenido: documento no verificado
                  </p>
                  {verification.discrepancies.map((d) => (
                    <p key={d} className="text-[14px]">
                      {d}
                    </p>
                  ))}
                  <p className="text-[13px] pt-1">
                    Selecciona el archivo firmado correcto o abre la comparación visual para comprobar ambos documentos.
                  </p>
                </div>
              </div>
            )}

            {/* Side-by-side comparison of Original vs Signed PDF */}
            {showCompare && dossier.originalDocument && dossier.signedDocument && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                <PdfViewer
                  bytes={dossier.originalDocument.bytes}
                  fileName={dossier.preparedOriginalFileName}
                  titleLabel="Original"
                  compact
                />
                <PdfViewer
                  bytes={dossier.signedDocument.bytes}
                  fileName={dossier.signedDocument.originalFileName}
                  titleLabel="Recibido (firmado)"
                  compact
                />
              </div>
            )}

            {!dossier.isDemoMode && verification.matchesCurrentPatient && verification.signatureCandidate && (
              <label className="flex items-start gap-3 p-4 border rounded-lg">
                <input type="checkbox" className="mt-1" checked={confirmedHash === dossier.signedDocument.sha256}
                  onChange={e => setConfirmedHash(e.target.checked ? dossier.signedDocument!.sha256 : null)} />
                <span>He comprobado que es el volante de este expediente y que la firma es válida en la plataforma o el validador corporativo.</span>
              </label>
            )}
            {/* Primary CTA to Archive */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[13px] text-[#5B6E75]">
                Nombre de archivo que se guardará en los tres destinos:{' '}
                <span className="font-mono font-semibold text-[#111D21]">
                  {dossier.signedFileName}
                </span>
              </p>

              <button
                type="button"
                onClick={() => onProceedToArchive(dossier.isDemoMode || confirmedHash === dossier.signedDocument?.sha256)}
                disabled={!canArchive}
                className="h-13 px-8 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <span>{t.signature.proceedToArchive}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
