import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ActiveDossier,
  AppConfiguration,
  ArchiveDestinationResult,
  DestinationKey,
} from '../types/bihotz';
import type { Translations } from '../i18n/translations';

interface StepArchiveAndFinishProps {
  dossier: ActiveDossier;
  config: AppConfiguration;
  isArchivingNow: boolean;
  errorMessage: string | null;
  onOpenSettings: () => void;
  onRunArchiving: () => void;
  onOpenDestinationFolder: (destKey: DestinationKey, result: ArchiveDestinationResult) => void;
  onStartNewProcedure: () => void;
  onAbandonDossier: () => void;
  t: Translations;
}

export function StepArchiveAndFinish({
  dossier,
  isArchivingNow,
  errorMessage,
  onOpenSettings,
  onRunArchiving,
  onOpenDestinationFolder,
  onStartNewProcedure,
  onAbandonDossier,
  t,
}: StepArchiveAndFinishProps) {

  const isCompleted = dossier.state === 'COMPLETED';
  const destinations: Array<{ key: DestinationKey; title: string }> = [
    { key: 'patient_folder', title: t.archive.destPatient },
    { key: 'daily_folder', title: t.archive.destDaily },
    { key: 'general_archive', title: t.archive.destGeneral },
  ];

  const resultsList = destinations.map((d) => ({
    ...d,
    result: dossier.archiveResults[d.key],
  }));

  const hasFailures = resultsList.some(
    (item) => item.result.status === 'failed' || item.result.status === 'already_exists'
  );
  const hasAnyStarted = resultsList.some((item) => item.result.status !== 'pending');

  const renderStatusLine = (res: ArchiveDestinationResult) => {
    if (res.status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#15803D]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Guardado correctamente</span>
        </span>
      );
    }
    if (res.status === 'copying') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0F5E63]">
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          <span>Copiando y comprobando integridad…</span>
        </span>
      );
    }
    if (res.status === 'already_exists') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#B45309]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Archivo existente (no sobrescrito)</span>
        </span>
      );
    }
    if (res.status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#B91C1C]">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>Error de copia · Pendiente de reintento</span>
        </span>
      );
    }
    return (
      <span className="text-[14px] text-[#5B6E75]">Pendiente de archivar</span>
    );
  };

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-10 space-y-8">
      {errorMessage && <div role="alert" className="p-4 rounded-lg bg-red-50 text-red-800">{errorMessage} <button type="button" onClick={onOpenSettings} className="underline font-semibold">Revisar configuración</button></div>}
      {/* Header: Completed Confirmation OR Archiving Action */}
      {isCompleted ? (
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-10 text-center">
          <div className="w-18 h-18 mx-auto mb-5 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
            <CheckCircle2 className="w-11 h-11" strokeWidth={2} />
          </div>
          <h1 className="text-[32px] font-bold tracking-tight text-[#111D21] mb-2">
            {t.archive.completedTitle}
          </h1>
          <p className="text-[17px] text-[#334850] mb-6">{t.archive.completedSubtitle}</p>

          {/* Concise Dossier Summary */}
          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[14px] text-[#4B5E65] pt-4 border-t border-[#E6ECEE]">
            <span>
              Paciente: <strong className="text-[#111D21]">{dossier.confirmedNombreApellidos}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              CIC: <strong className="text-[#111D21]">{dossier.confirmedCic}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Expediente: <strong className="text-[#111D21]">{dossier.expedienteNumber}</strong>
            </span>
          </div>
          <div className="mt-6"><button type="button" onClick={onStartNewProcedure} className="bg-[#0F5E63] text-white rounded-lg px-8 py-4 font-semibold text-lg">Tramitar otro volante</button></div>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE4E7] rounded-xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h1 className="text-[28px] font-bold tracking-tight text-[#111D21]">
              {t.archive.title}
            </h1>
            <p className="text-[15px] text-[#5B6E75] max-w-[660px]">{t.archive.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRunArchiving}
              disabled={isArchivingNow}
              className="h-13 px-8 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isArchivingNow ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Archivando y verificando…</span>
                </>
              ) : hasFailures ? (
                <>
                  <RefreshCw className="w-5 h-5" />
                  <span>{t.archive.retryFailed}</span>
                </>
              ) : (
                <span>{t.archive.startArchiving}</span>
              )}
            </button>

            <button
              type="button"
              onClick={onAbandonDossier}
              disabled={isArchivingNow}
              className="h-13 px-5 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[14px] font-medium whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              Abandonar proceso
            </button>
          </div>
        </div>
      )}

      {/* Three Independent Destination Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {resultsList.map(({ key, title, result }) => {
          const borderColor =
            result.status === 'verified'
              ? 'border-[#BBF7D0]'
              : result.status === 'failed'
              ? 'border-[#FECACA]'
              : result.status === 'already_exists'
              ? 'border-[#FCD34D]'
              : 'border-[#DCE4E7]';

          return (
            <div
              key={key}
              className={`bg-white border ${borderColor} rounded-xl p-6 flex flex-col justify-between gap-5`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-semibold text-[#111D21]">{title}</h2>
                  <HardDrive className="w-4 h-4 text-[#647880] shrink-0" />
                </div>

                <div>{renderStatusLine(result)}</div>

                <div className="pt-2 border-t border-[#EDF2F4] space-y-2 text-[13px]">
                  <div>
                    <span className="text-[#5B6E75] block">Nombre del fichero</span>
                    <span className="font-mono font-medium text-[#111D21] break-all">
                      {result.fileName}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#5B6E75] block">Ubicación</span>
                    <span className="font-mono text-[12px] text-[#334850] break-all">
                      {result.targetDirectoryPath}
                    </span>
                  </div>
                </div>

                {/* Integrity confirmation */}
                <div className="flex items-center gap-2 text-[13px] pt-1">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      result.integrityVerified ? 'text-[#15803D]' : 'text-[#94A3B8]'
                    }`}
                  />
                  <span
                    className={
                      result.integrityVerified
                        ? 'text-[#15803D] font-medium'
                        : 'text-[#647880]'
                    }
                  >
                    {result.integrityVerified
                      ? t.archive.integrityOk
                      : t.archive.integrityPending}
                  </span>
                </div>

                {result.sha256 && (
                  <details className="text-xs text-[#647880]"><summary>Detalles de comprobación</summary><p className="break-all">{result.sha256}</p></details>
                )}

                {result.errorMessage && (
                  <p className="text-[13px] text-[#B91C1C] bg-[#FEF2F2] p-3 rounded-lg border border-[#FECACA]">
                    {result.errorMessage}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#EDF2F4] flex items-center justify-between gap-2">
                <span className="text-[12px] text-[#647880]">
                  {result.storageAdapter === 'file_system_api'
                    ? 'Carpeta real autorizada'
                    : 'Entorno demostración'}
                </span>

                {result.status === 'verified' && (
                  <button
                    type="button"
                    onClick={() => onOpenDestinationFolder(key, result)}
                    className="h-9 px-3.5 rounded-lg border border-[#0F5E63] bg-white hover:bg-[#EFF7F7] text-[#0F5E63] text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>{t.archive.openFolder}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Partial Failure Guidance */}
      {hasAnyStarted && hasFailures && !isCompleted && (
        <div
          role="alert"
          className="p-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-[15px] font-semibold text-[#991B1B]">
              El expediente no se dará por finalizado hasta verificar las tres copias.
            </p>
            <p className="text-[14px] text-[#7F1D1D]">
              Las copias completadas se conservan intactas. Comprueba el acceso al destino con incidencia en Configuración y pulsa Reintentar. No borres ni sustituyas archivos existentes sin comprobarlos.
            </p>
          </div>
          <button type="button" onClick={onOpenSettings} disabled={isArchivingNow} className="underline font-semibold text-red-800">Revisar configuración</button>
        </div>
      )}


    </div>
  );
}
