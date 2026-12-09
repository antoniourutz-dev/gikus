import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderClock,
  Play,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { HistoryEntry } from '../types/bihotz';
import type { Translations } from '../i18n/translations';

interface HistoryViewProps {
  entries: HistoryEntry[];
  hasActiveDossier: boolean;
  activeDossierId?: string;
  onResumeEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onStartNewFromEmpty: () => void;
  t: Translations;
}

type HistoryFilter = 'all' | 'pending' | 'completed' | 'incidents';

export function HistoryView({
  entries,
  hasActiveDossier,
  activeDossierId,
  onResumeEntry,
  onDeleteEntry,
  onStartNewFromEmpty,
  t,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filtered = entries.filter((entry) => {
    if (filter === 'pending') {
      return entry.statusLabel === 'in_progress' || entry.statusLabel === 'pending_signature';
    }
    if (filter === 'completed') return entry.statusLabel === 'completed';
    if (filter === 'incidents') return entry.hasIncidents || entry.statusLabel === 'incident';
    return true;
  });

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return iso;
    }
  };

  const renderStatus = (entry: HistoryEntry) => {
    if (entry.statusLabel === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#15803D]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Completada</span>
        </span>
      );
    }
    if (entry.statusLabel === 'incident') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#B91C1C]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Con incidencia</span>
        </span>
      );
    }
    if (entry.statusLabel === 'pending_signature') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#B45309]">
          <Clock className="w-4 h-4 shrink-0" />
          <span>Pendiente de firma</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0F5E63]">
        <Clock className="w-4 h-4 shrink-0" />
        <span>En curso</span>
      </span>
    );
  };

  const filterTabs: Array<{ id: HistoryFilter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'pending', label: 'Pendientes' },
    { id: 'completed', label: 'Completados' },
    { id: 'incidents', label: 'Incidencias' },
  ];

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#111D21]">
            {t.history.title}
          </h1>
          <p className="text-[15px] text-[#5B6E75] mt-1">{t.history.subtitle}</p>
        </div>

        {/* Interactive segmented filter control */}
        <div className="inline-flex items-center gap-1 p-1 bg-[#EBF1F3] rounded-lg self-start">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-9 px-3.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-[#111D21] shadow-xs'
                  : 'text-[#4B5E65] hover:text-[#111D21]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="p-4 rounded-xl bg-white border border-[#DCE4E7] flex items-center gap-3 text-[13px] text-[#4B5E65]">
        <ShieldCheck className="w-4 h-4 text-[#0F5E63] shrink-0" />
        <span>{t.history.privacyNote}</span>
      </div>

      {/* Empty State or Clean List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE4E7] rounded-xl p-12 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#EFF7F7] text-[#0F5E63] flex items-center justify-center">
            <FolderClock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-[18px] font-semibold text-[#111D21]">
              {entries.length === 0
                ? t.history.emptyTitle
                : 'No hay expedientes en este filtro'}
            </h2>
            <p className="text-[14px] text-[#5B6E75] mt-1">{t.history.emptySubtitle}</p>
          </div>
          {entries.length === 0 && (
            <button
              type="button"
              onClick={onStartNewFromEmpty}
              className="h-11 px-6 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[14px] font-semibold whitespace-nowrap"
            >
              Ir a nueva tramitación
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#DCE4E7] rounded-xl divide-y divide-[#E6ECEE] overflow-hidden">
          {filtered.map((entry) => {
            const isCurrentlyOpen = activeDossierId === entry.id;
            return (
              <div
                key={entry.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFDFD] transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-[15px] font-semibold text-[#111D21] tabular-nums">
                      {entry.expedienteNumber}
                    </span>
                    <span className="text-[#CBD5DA]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[14px] text-[#0F5E63] tabular-nums">
                      CIC {entry.cicReference}
                    </span>
                    <span className="text-[#CBD5DA]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[14px] text-[#4B5E65]">
                      Iniciales: {entry.patientInitials}
                    </span>
                    {entry.isDemoMode && (
                      <>
                        <span className="text-[#CBD5DA]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[13px] font-medium text-[#B45309]">
                          Demostración
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#5B6E75]">
                    <span className="tabular-nums">{formatDate(entry.date)}</span>
                    <span aria-hidden="true">·</span>
                    {renderStatus(entry)}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Destinos verificados: {entry.destinationsCompleted}/{entry.destinationsTotal}
                    </span>
                  </div>

                  {entry.incidentSummary && (
                    <p className="text-[13px] text-[#B91C1C] pt-0.5">{entry.incidentSummary}</p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {entry.canResume && (
                    <button
                      type="button"
                      onClick={() => onResumeEntry(entry.id)}
                      disabled={hasActiveDossier && !isCurrentlyOpen}
                      title={
                        hasActiveDossier && !isCurrentlyOpen
                          ? 'Finaliza o pausa el expediente activo antes de recuperar otro'
                          : undefined
                      }
                      className="h-10 px-4 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {isCurrentlyOpen ? 'Volver al expediente' : t.history.resumeButton}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    disabled={isCurrentlyOpen}
                    className="h-10 w-10 rounded-lg border border-[#DCE4E7] text-[#5B6E75] hover:text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2] inline-flex items-center justify-center disabled:opacity-35"
                    aria-label="Eliminar registro del historial"
                    title="Eliminar registro del historial"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
