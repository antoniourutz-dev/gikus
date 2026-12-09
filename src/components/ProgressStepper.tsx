import { Check, FlaskConical, X } from 'lucide-react';
import type { WorkflowStage } from '../types/bihotz';
import type { Translations } from '../i18n/translations';

interface ProgressStepperProps {
  currentStage: WorkflowStage;
  isCompleted: boolean;
  isDemoMode: boolean;
  expedienteNumber?: string;
  canAbandon?: boolean;
  onAbandon?: () => void;
  t: Translations;
}

export function ProgressStepper({
  currentStage,
  isCompleted,
  isDemoMode,
  expedienteNumber,
  canAbandon = false,
  onAbandon,
  t,
}: ProgressStepperProps) {
  const steps: Array<{ stage: WorkflowStage; label: string }> = [
    { stage: 1, label: t.stages.receive },
    { stage: 2, label: t.stages.identify },
    { stage: 3, label: t.stages.signature },
    { stage: 4, label: t.stages.archive },
  ];

  return (
    <div className="bg-white border-b border-[#DCE4E7]">
      {isDemoMode && (
        <div className="bg-[#FFFBEB] border-b border-[#FCD34D]">
          <div className="max-w-[1480px] mx-auto px-8 py-2.5 flex items-center justify-between gap-4 text-[13px] text-[#92400E]">
            <div className="flex items-center gap-2.5">
              <FlaskConical className="w-4 h-4 shrink-0 text-[#B45309]" />
              <span className="font-semibold">{t.demoBanner.title}</span>
              <span aria-hidden="true">·</span>
              <span>{t.demoBanner.subtitle}</span>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-[1480px] mx-auto px-4 sm:px-8 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ol className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Progreso de la tramitación">
            {steps.map((step) => {
              const done = isCompleted || step.stage < currentStage;
              const active = !isCompleted && step.stage === currentStage;

              return (
                <li
                  key={step.stage}
                  className="flex items-center gap-3 min-w-0"
                  aria-current={active ? 'step' : undefined}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[14px] font-semibold shrink-0 transition-colors tabular-nums ${
                      done
                        ? 'bg-[#15803D] text-white'
                        : active
                        ? 'bg-[#0F5E63] text-white'
                        : 'bg-[#EDF2F4] text-[#5B6E75]'
                    }`}
                  >
                    {done ? <Check className="w-4 h-4" strokeWidth={2.5} /> : step.stage}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[14px] ${
                        done
                          ? 'font-medium text-[#15803D]'
                          : active
                          ? 'font-semibold text-[#111D21]'
                          : 'font-normal text-[#647880]'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="flex items-center gap-4 shrink-0">
            {expedienteNumber && (
              <div className="hidden xl:flex items-center gap-2 text-[13px] text-[#5B6E75]">
                <span>Expediente</span>
                <span className="font-mono font-medium text-[#111D21] tabular-nums">
                  {expedienteNumber}
                </span>
              </div>
            )}

            {canAbandon && !isCompleted && onAbandon && (
              <button
                type="button"
                onClick={onAbandon}
                className="h-9 px-3.5 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-4 h-4" />
                <span>Abandonar proceso</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
