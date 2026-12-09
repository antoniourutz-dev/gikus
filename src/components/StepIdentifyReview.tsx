import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderCheck,
  FolderPlus,
  FileText,
  Info,
  Loader2,
  XCircle,
} from 'lucide-react';
import type {
  ActiveDossier,
  AppConfiguration,
  FieldRecognitionStatus,
  FolderConflictInfo,
} from '../types/bihotz';
import type { Translations } from '../i18n/translations';
import { NamingService } from '../services/NamingService';
import { ValidationService } from '../services/ValidationService';
import { PdfViewer } from './PdfViewer';

interface StepIdentifyReviewProps {
  dossier: ActiveDossier;
  config: AppConfiguration;
  isPreparing: boolean;
  folderConflict: FolderConflictInfo | null;
  errorMessage: string | null;
  onConfirmAndPrepare: (params: {
    nombreApellidos: string;
    cic: string;
    entidad: string;
    nonBihotzOverrideConfirmed: boolean;
    confirmReuseExistingFolder?: boolean;
  }) => void;
  onOpenSettings: () => void;
  onDismissConflict: () => void;
  onCancelDossier: () => void;
  t: Translations;
}

export function StepIdentifyReview({
  dossier,
  config,
  isPreparing,
  folderConflict,
  errorMessage,
  onConfirmAndPrepare,
  onOpenSettings,
  onDismissConflict,
  onCancelDossier,
  t,
}: StepIdentifyReviewProps) {
  const extraction = dossier.extraction;

  const [nombre, setNombre] = useState(
    dossier.confirmedNombreApellidos || extraction?.nombreApellidos || ''
  );
  const [cic, setCic] = useState(dossier.confirmedCic || extraction?.cic || '');
  const [nonBihotzOverride, setNonBihotzOverride] = useState(
    Boolean(dossier.nonBihotzOverrideConfirmed)
  );
  const [touched, setTouched] = useState(false);

  const isBihotz = extraction?.isBihotzEntity ?? false;
  const detectedEntity =
    extraction?.entidadDerivacion || 'No identificada en el documento';

  const validation = ValidationService.validatePatientFields(
    nombre,
    cic,
    isBihotz,
    nonBihotzOverride
  );

  const previewVars = {
    cic: cic.trim(),
    nombreApellidos: nombre.trim(),
    date: new Date(dossier.receivedAt),
    expediente: dossier.expedienteNumber,
  };

  const folderPreview = NamingService.buildPatientFolderName(config, previewVars);
  const filePreview = NamingService.buildOriginalPdfName(config, previewVars);

  const renderFieldStatus = (status: FieldRecognitionStatus | undefined) => {
    if (status === 'identified') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#15803D]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.identify.statusIdentified}</span>
        </span>
      );
    }
    if (status === 'review_needed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#B45309]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t.identify.statusReview}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#B91C1C]">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>{t.identify.statusNotFound}</span>
      </span>
    );
  };

  const handleSubmit = (confirmReuseExistingFolder = false) => {
    setTouched(true);
    if (!validation.valid) return;
    onConfirmAndPrepare({
      nombreApellidos: nombre.trim(),
      cic: cic.trim(),
      entidad: isBihotz
        ? detectedEntity
        : `${detectedEntity} (revisado manualmente para BIHOTZ)`,
      nonBihotzOverrideConfirmed: nonBihotzOverride,
      confirmReuseExistingFolder,
    });
  };

  return (
    <div className="max-w-[1480px] mx-auto px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone (~60% -> 7/12 columns): Functional PDF Viewer */}
        <div className="lg:col-span-7 lg:sticky lg:top-20">
          {dossier.originalDocument && (
            <PdfViewer
              bytes={dossier.originalDocument.bytes}
              fileName={dossier.originalDocument.originalFileName}
              highlights={extraction?.highlights ?? []}
              titleLabel="Cabecera del volante"
              compact
            />
          )}
        </div>

        {/* Right Zone (~40% -> 5/12 columns): Identified Patient Data & Confirmation */}
        <div className="lg:col-span-5 bg-white border border-[#DCE4E7] rounded-xl p-5 space-y-4">
          <div>
            <h1 className="text-[24px] font-bold tracking-tight text-[#111D21] mb-1.5">
              {t.identify.title}
            </h1>
            <p className="text-[14px] text-[#5B6E75]">{t.identify.subtitle}</p>
            {extraction && <p className="text-sm mt-2 text-[#4B5E65]">Compara los dos campos con la cabecera del PDF antes de continuar.</p>}
          </div>

          {/* General error message */}
          {errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[14px] text-[#991B1B] flex items-start gap-2.5"
            >
              <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#DC2626]" />
              <div><p>{errorMessage}</p><button type="button" onClick={onOpenSettings} className="underline mt-2 font-semibold">Revisar configuración</button></div>
            </div>
          )}

          {extraction?.warnings.length ? <div role="status" className="p-3 rounded-lg bg-amber-50 text-amber-900 text-sm space-y-1">{extraction.warnings.map(w => <p key={w}>{w}</p>)}</div> : null}
          {/* Field 1: Nombre y apellidos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="patient-name-input"
                className="text-[14px] font-semibold text-[#111D21]"
              >
                {t.identify.patientNameLabel}
              </label>
              {renderFieldStatus(
                nombre.trim() !== (extraction?.nombreApellidos ?? '').trim() && nombre.trim()
                  ? 'review_needed'
                  : extraction?.nameStatus
              )}
            </div>
            <input
              id="patient-name-input"
              type="text"
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                if (folderConflict) onDismissConflict();
              }}
              placeholder={t.identify.patientNamePlaceholder}
              className={`w-full h-12 px-4 rounded-lg border text-[16px] font-medium text-[#111D21] bg-white transition-colors ${
                touched && validation.nameError
                  ? 'border-[#DC2626] bg-[#FEF2F2]/40'
                  : 'border-[#C2D1D6] focus:border-[#0F5E63]'
              }`}
              disabled={isPreparing}
              autoComplete="off"
            />
            {touched && validation.nameError && (
              <p className="text-[13px] text-[#B91C1C]">{validation.nameError}</p>
            )}
          </div>

          {/* Field 2: Número CIC (strict string preserving leading zeros) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="patient-cic-input"
                className="text-[14px] font-semibold text-[#111D21]"
              >
                {t.identify.cicLabel}
              </label>
              {renderFieldStatus(
                cic.trim() !== (extraction?.cic ?? '').trim() && cic.trim()
                  ? 'review_needed'
                  : extraction?.cicStatus
              )}
            </div>
            <input
              id="patient-cic-input"
              type="text"
              inputMode="numeric"
              value={cic}
              onChange={(e) => {
                // Keep digits only as string so leading zeros are never stripped
                const cleaned = e.target.value.replace(/[^0-9]/g, '');
                setCic(cleaned);
                if (folderConflict) onDismissConflict();
              }}
              placeholder={t.identify.cicPlaceholder}
              className={`w-full h-12 px-4 rounded-lg border font-mono text-[18px] font-semibold tracking-wider text-[#111D21] tabular-nums bg-white transition-colors ${
                touched && validation.cicError
                  ? 'border-[#DC2626] bg-[#FEF2F2]/40'
                  : 'border-[#C2D1D6] focus:border-[#0F5E63]'
              }`}
              disabled={isPreparing}
              autoComplete="off"
            />
            <p className="text-[12px] text-[#5B6E75]">{t.identify.cicHelper}</p>
            {touched && validation.cicError && (
              <p className="text-[13px] text-[#B91C1C] font-medium">{validation.cicError}</p>
            )}
          </div>

          {/* Derivation Entity Verification */}
          <div
            className={`p-4 rounded-lg border ${
              isBihotz
                ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                : 'bg-[#FFFBEB] border-[#FCD34D]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isBihotz ? (
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5 min-w-0">
                <p className="text-[12px] font-semibold text-[#4B5E65]">
                  {t.identify.entityLabel}
                </p>
                <p
                  className={`text-[15px] font-semibold ${
                    isBihotz ? 'text-[#14532D]' : 'text-[#92400E]'
                  }`}
                >
                  {detectedEntity}
                </p>

                {!isBihotz && (
                  <div className="pt-2 space-y-3">
                    <p className="text-[13px] text-[#92400E] leading-relaxed">
                      {t.identify.nonBihotzMessage}
                    </p>
                    <label className="flex items-start gap-2.5 cursor-pointer text-[13px] font-medium text-[#78350F]">
                      <input
                        type="checkbox"
                        disabled={isPreparing}
                        checked={nonBihotzOverride}
                        onChange={(e) => setNonBihotzOverride(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0F5E63]"
                      />
                      <span>{t.identify.nonBihotzConfirmCheck}</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Existing Patient Folder Conflict Resolution */}
          {folderConflict && (
            <div
              role="alert"
              className={`p-4 rounded-lg border space-y-3 ${
                folderConflict.isSamePatientName
                  ? 'bg-[#FFFBEB] border-[#F59E0B]'
                  : 'bg-[#FEF2F2] border-[#EF4444]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <FolderCheck
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    folderConflict.isSamePatientName ? 'text-[#B45309]' : 'text-[#DC2626]'
                  }`}
                />
                <div className="space-y-1">
                  <p className="text-[15px] font-semibold text-[#111D21]">
                    {t.identify.conflictTitle}
                  </p>
                  <p className="text-[13px] text-[#334850]">
                    {folderConflict.isSamePatientName
                      ? t.identify.conflictSamePatient
                      : t.identify.conflictDifferentPatient}
                  </p>
                  <p className="text-[13px] font-mono font-medium text-[#111D21] pt-1">
                    Carpeta encontrada: {folderConflict.existingFolderName}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {folderConflict.isSamePatientName && (
                  <button
                    type="button"
                    onClick={() => handleSubmit(true)}
                    disabled={isPreparing}
                    className="h-10 px-4 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[13px] font-semibold whitespace-nowrap"
                  >
                    {t.identify.conflictReuseButton}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissConflict}
                  className="h-10 px-4 rounded-lg bg-white border border-[#CBD5DA] text-[#23373E] hover:bg-[#F8FAFB] text-[13px] font-medium whitespace-nowrap"
                >
                  {t.identify.conflictReviewButton}
                </button>
              </div>
            </div>
          )}

          {/* Live Naming Preview */}
          <details className="pt-3 border-t border-[#E6ECEE] space-y-3">
            <summary className="text-sm cursor-pointer font-medium text-[#4B5E65]">Ver nombres de carpeta y archivo</summary>
            <div className="space-y-2.5 text-[13px]">
              <div className="flex items-start gap-2.5">
                <FolderPlus className="w-4 h-4 text-[#0F5E63] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-[#5B6E75] block">{t.identify.folderPreviewLabel}</span>
                  <span className="font-mono font-medium text-[#111D21] break-all">
                    {folderPreview}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-[#0F5E63] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-[#5B6E75] block">{t.identify.filePreviewLabel}</span>
                  <span className="font-mono font-medium text-[#111D21] break-all">
                    {filePreview}
                  </span>
                </div>
              </div>
            </div>
          </details>

          {/* Privacy confirmation reminder */}
          <div className="flex items-center gap-2 text-[12px] text-[#647880]">
            <Info className="w-4 h-4 shrink-0 text-[#0F5E63]" />
            <span>
              Solo se utilizan Nombre, CIC y Entidad. No se registra TIS, teléfono ni datos clínicos.
            </span>
          </div>

          {/* Primary Action */}
          <div className="pt-2 space-y-3">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={isPreparing || validation.entityBlocked || Boolean(folderConflict)}
              className="w-full h-13 px-6 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
            >
              {isPreparing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Preparando carpeta y archivo…</span>
                </>
              ) : (
                <span>Confirmar datos y preparar firma</span>
              )}
            </button>

            <button
              type="button"
              onClick={onCancelDossier}
              disabled={isPreparing}
              className="w-full h-10 px-4 rounded-lg text-[14px] font-medium text-[#5B6E75] hover:text-[#111D21] hover:bg-[#F3F7F8] transition-colors"
            >
              {t.identify.cancelButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
