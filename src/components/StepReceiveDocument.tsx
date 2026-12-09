import { useRef, useState, type DragEvent } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import type { AnalysisProgress } from '../types/bihotz';
import type { Translations } from '../i18n/translations';
import { DEMO_SCENARIOS } from '../services/DemoGeneratorService';

interface StepReceiveDocumentProps {
  isAnalyzing: boolean;
  analysisProgress: AnalysisProgress | null;
  errorMessage: string | null;
  isDemoMode: boolean;
  needsSetup: boolean;
  onOpenSettings: () => void;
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
  needsSetup,
  onOpenSettings,
  onAbandonAnalysis,
  onSelectFile,
  onSelectDemoScenario,
  onError,
  t,
}: StepReceiveDocumentProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (needsSetup && !isDemoMode) return;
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
              ? 'Leyendo el documento escaneado. Puede tardar unos instantes.'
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
    <div className="max-w-[760px] mx-auto py-12 px-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-3">{isDemoMode ? 'Practica con un volante ficticio' : 'Tramitar un volante BIHOTZ'}</h1>
        <p className="text-base text-[#4B5E65]">{isDemoMode ? 'Prueba el proceso completo sin utilizar datos reales.' : 'Guarda el PDF adjunto del correo y selecciónalo aquí. GIKUS leerá los datos automáticamente.'}</p>
      </div>
      {errorMessage && <div role="alert" className="mb-5 p-4 rounded-xl bg-red-50 text-red-800 border border-red-200">{errorMessage}</div>}
      {!isDemoMode && needsSetup && <div role="status" className="mb-5 p-4 rounded-lg border border-amber-200 bg-amber-50 text-amber-900"><p className="font-semibold">Preparación inicial</p><p className="text-sm mt-1">Antes de tramitar, vincula las tres carpetas de destino en Configuración. Si solo quieres practicar, activa allí la demostración.</p><button type="button" onClick={onOpenSettings} className="mt-3 underline font-semibold">Abrir configuración</button></div>}
      {isDemoMode ? (
        <div className="bg-white border border-[#DCE4E7] rounded-xl p-8 text-center space-y-5">
          <button type="button" onClick={() => onSelectDemoScenario('digital_standard')} className="bg-[#0F5E63] text-white rounded-lg px-8 py-4 font-semibold text-lg">Empezar demostración</button>
          <details className="text-left border-t pt-4">
            <summary className="cursor-pointer text-sm text-[#4B5E65]">Otros casos de prueba</summary>
            <div className="grid gap-2 mt-4">
              {DEMO_SCENARIOS.filter(s => s.id !== 'digital_standard').map(s => <button key={s.id} onClick={() => onSelectDemoScenario(s.id)} className="text-left border rounded-lg p-3 hover:bg-[#EFF7F7]">{s.title}</button>)}
            </div>
          </details>
        </div>
      ) : (
        <div onDragOver={e => { e.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-10 text-center bg-white ${isDragging ? 'border-[#0F5E63] bg-[#EFF7F7]' : 'border-[#C2D1D6]'}`}>
          <FileUp className="w-12 h-12 mx-auto mb-4 text-[#0F5E63]" />
          <h2 className="text-xl font-semibold mb-2">Arrastra aquí el volante PDF</h2>
          <p className="text-sm text-[#5B6E75] mb-6">O selecciona el archivo guardado en tu equipo.</p>
          <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={e => { handleFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" disabled={needsSetup} onClick={() => fileInputRef.current?.click()} className="disabled:opacity-50 bg-[#0F5E63] text-white rounded-lg px-8 py-4 font-semibold text-lg">Seleccionar PDF</button>
          <p className="mt-6 text-sm text-[#5B6E75]">Un volante cada vez. La lectura se realiza en tu equipo.</p>
        </div>
      )}
      <p className="text-center mt-6 text-sm text-[#5B6E75]">Después comprobarás el nombre y CIC, gestionarás la firma y GIKUS guardará las tres copias.</p>
    </div>
  );
}
