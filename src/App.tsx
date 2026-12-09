import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  ActiveDossier,
  AnalysisProgress,
  AppConfiguration,
  AppSection,
  ArchiveDestinationResult,
  DestinationKey,
  FolderConflictInfo,
  HistoryEntry,
  SignatureStatus,
} from './types/bihotz';
import { getTranslations } from './i18n/translations';
import { ArchiveService } from './services/ArchiveService';
import { AuditService } from './services/AuditService';
import { ConfigurationService } from './services/ConfigurationService';
import { DemoGeneratorService } from './services/DemoGeneratorService';
import { DocumentService } from './services/DocumentService';
import { FileSystemService } from './services/FileSystemService';
import { NamingService } from './services/NamingService';
import { ValidationService } from './services/ValidationService';
import { WorkflowService } from './services/WorkflowService';
import { TopBar } from './components/TopBar';
import { ProgressStepper } from './components/ProgressStepper';
import { StepReceiveDocument } from './components/StepReceiveDocument';
import { StepIdentifyReview } from './components/StepIdentifyReview';
import { StepSignatureManagement } from './components/StepSignatureManagement';
import { StepArchiveAndFinish } from './components/StepArchiveAndFinish';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import {
  FolderExplorerModal,
  type FolderExplorerData,
} from './components/FolderExplorerModal';

export default function App() {
  const [config, setConfig] = useState<AppConfiguration>(() => ConfigurationService.load());
  const [activeSection, setActiveSection] = useState<AppSection>('workflow');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [dossier, setDossier] = useState<ActiveDossier | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => AuditService.loadHistory());

  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [folderConflict, setFolderConflict] = useState<FolderConflictInfo | null>(null);
  const [isPreparingFolder, setIsPreparingFolder] = useState(false);
  const [isVerifyingSigned, setIsVerifyingSigned] = useState(false);
  const [isArchivingNow, setIsArchivingNow] = useState(false);
  const [pendingCancelConfirm, setPendingCancelConfirm] = useState(false);
  const [pausedNotice, setPausedNotice] = useState<string | null>(null);
  const [folderModalData, setFolderModalData] = useState<FolderExplorerData | null>(null);
  const [todayFolderStatus, setTodayFolderStatus] = useState<{
    folderName: string;
    fullPath: string;
    alreadyExisted: boolean;
    storageAdapter: 'file_system_api' | 'demo_sandbox';
  } | null>(null);

  // Used to cleanly discard in-flight analysis if the user abandons during Step 1
  const activeOperationTokenRef = useRef(0);

  const t = getTranslations(config.preferences.language);
  const hasActiveDossier = WorkflowService.hasUnresolvedDossier(dossier);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('text-scale-large', config.preferences.textSize === 'large');
    root.classList.toggle('high-contrast', config.preferences.highContrast);
    root.lang = config.preferences.language;
  }, [config.preferences]);

  useEffect(() => {
    let mounted = true;
    const recover = async () => {
      const latest = await AuditService.loadLatestPendingDossier();
      if (mounted && latest && WorkflowService.hasUnresolvedDossier(latest)) {
        setDossier(latest);
        setIsDemoMode(latest.isDemoMode);
      }
    };
    void recover();
    return () => {
      mounted = false;
    };
  }, []);

  const persistDossierState = useCallback((next: ActiveDossier) => {
    setDossier(next);
    const updatedHistory = AuditService.upsertHistoryFromDossier(next);
    setHistory(updatedHistory);
    void AuditService.saveRecoverableDossier(next);
  }, []);

  const handleUpdateConfig = (next: AppConfiguration) => {
    setConfig(next);
    ConfigurationService.save(next);
  };

  const handleToggleDemoMode = () => {
    if (hasActiveDossier) return;
    setIsDemoMode((prev) => !prev);
    setErrorMessage(null);
    setPausedNotice(null);
    setTodayFolderStatus(null);
  };

  // Shared Folder Explorer Opener (works for Patient folder, Daily BIHOTZ DD-MM-AAAA folder, and General archive)
  const openFolderExplorer = async (params: {
    rootKey: 'patientsRoot' | 'dailyRegister' | 'generalArchive';
    subFolderName?: string;
    title: string;
    fullPath: string;
    demoFlag: boolean;
  }) => {
    const listing = await FileSystemService.listFolderContents(
      params.rootKey,
      params.subFolderName,
      params.demoFlag
    );
    setFolderModalData({
      title: params.title,
      folderName: params.subFolderName || params.title,
      fullPath: params.fullPath,
      storageAdapter: listing.storageAdapter,
      files: listing.files,
    });
  };

  // Create today's BIHOTZ DD-MM-AAAA folder
  const handleCreateTodayFolder = async () => {
    setErrorMessage(null);
    const todayName = NamingService.buildTodayBihotzFolderName();
    const res = await FileSystemService.createTodayBihotzFolder(config, isDemoMode, todayName);
    if (!res.success) {
      setErrorMessage(res.errorMessage ?? 'No se pudo crear la carpeta del día en curso.');
      return;
    }
    setTodayFolderStatus({
      folderName: res.folderName,
      fullPath: res.fullPath,
      alreadyExisted: res.alreadyExisted,
      storageAdapter: res.storageAdapter,
    });
  };

  const handleOpenTodayFolder = () => {
    const folderName =
      todayFolderStatus?.folderName ?? NamingService.buildTodayBihotzFolderName();
    const fullPath =
      todayFolderStatus?.fullPath ?? `${config.folders.dailyRegister}\\${folderName}`;

    void openFolderExplorer({
      rootKey: 'dailyRegister',
      subFolderName: folderName,
      title: 'Carpeta diaria',
      fullPath,
      demoFlag: isDemoMode,
    });
  };

  // STEP 1: Analyze real PDF or synthetic Demo PDF locally
  const startAnalysis = async (
    payloadPromise: Promise<
      ReturnType<typeof DocumentService.ingestBytes> extends Promise<infer R> ? R : never
    >,
    demoFlag: boolean
  ) => {
    if (hasActiveDossier) {
      setErrorMessage(t.common.activeBlockedMessage);
      return;
    }

    const opToken = ++activeOperationTokenRef.current;

    setErrorMessage(null);
    setPausedNotice(null);
    setFolderConflict(null);
    setPendingCancelConfirm(false);

    const fresh = WorkflowService.createFreshDossier(config, demoFlag);
    fresh.state = 'ANALYZING';
    setDossier(fresh);
    setAnalysisProgress({
      stepIndex: 0,
      message: t.receive.analyzingSteps.reading,
      percent: 12,
    });

    try {
      const docPayload = await payloadPromise;
      if (demoFlag && !docPayload.isSyntheticDemo) { setDossier(null); setErrorMessage("Desactiva el modo demostración para importar archivos propios."); return; }
      if (activeOperationTokenRef.current !== opToken) return;

      const extraction = await DocumentService.analyzeDocument(
        docPayload,
        config.preferences.language,
        (prog) => {
          if (activeOperationTokenRef.current === opToken) {
            setAnalysisProgress(prog);
          }
        }
      );

      if (activeOperationTokenRef.current !== opToken) return;

      const reviewedDossier: ActiveDossier = {
        ...fresh,
        state: 'IDENTIFY_REVIEW',
        updatedAt: new Date().toISOString(),
        originalDocument: docPayload,
        extraction,
        confirmedNombreApellidos: extraction.nombreApellidos,
        confirmedCic: extraction.cic,
        confirmedEntidad: extraction.entidadDerivacion,
        incidents: extraction.isBihotzEntity
          ? []
          : ['Entidad de derivación distinta de BIHOTZ: requiere revisión expresa.'],
      };

      persistDossierState(reviewedDossier);
    } catch (err) {
      if (activeOperationTokenRef.current !== opToken) return;
      setDossier(null);
      const code = err instanceof Error ? err.message : '';
      if (code === 'ONLY_PDF_ALLOWED' || code === 'INVALID_PDF_HEADER') {
        setErrorMessage(t.receive.onlyPdfError);
      } else {
        setErrorMessage(
          'No hemos podido leer el archivo PDF seleccionado. Comprueba que no esté dañado ni protegido con contraseña.'
        );
      }
    } finally {
      if (activeOperationTokenRef.current === opToken) {
        setAnalysisProgress(null);
      }
    }
  };

  const handleSelectRealFile = (file: File) => {
    void startAnalysis(DocumentService.ingestFile(file), isDemoMode);
  };

  const handleSelectDemoScenario = (scenarioId: string) => {
    const loadDemo = async () => {
      const { bytes, fileName } = await DemoGeneratorService.generateScenarioPdf(scenarioId);
      return DocumentService.ingestBytes(bytes, fileName, {
        isSyntheticDemo: true,
        demoScenarioId: scenarioId,
      });
    };
    void startAnalysis(loadDemo(), true);
  };

  // STEP 2 -> STEP 3: Mandatory human confirmation, conflict check, folder creation & original PDF copy
  const handleConfirmAndPrepare = async (params: {
    nombreApellidos: string;
    cic: string;
    entidad: string;
    nonBihotzOverrideConfirmed: boolean;
    confirmReuseExistingFolder?: boolean;
  }) => {
    if (!dossier || !dossier.originalDocument) return;
    if (!ValidationService.validatePatientFields(params.nombreApellidos, params.cic, Boolean(dossier.extraction?.isBihotzEntity), params.nonBihotzOverrideConfirmed).valid) return;
    if (!dossier.isDemoMode && !FileSystemService.getAuthorizationState().patientsRoot) {
      setErrorMessage('Autoriza la carpeta de pacientes en Configuración antes de continuar.');
      return;
    }
    if (!WorkflowService.canTransition(dossier.state, 'PREPARING_FOLDER')) return;

    setErrorMessage(null);
    setIsPreparingFolder(true);

    try {
      const existingConflict = await FileSystemService.findExistingPatientFolderByCic(
        params.cic,
        params.nombreApellidos,
        dossier.isDemoMode
      );

      if (existingConflict && !params.confirmReuseExistingFolder) {
        setFolderConflict(existingConflict);
        setIsPreparingFolder(false);
        return;
      }

      if (existingConflict && !existingConflict.isSamePatientName) {
        setFolderConflict(existingConflict);
        setIsPreparingFolder(false);
        return;
      }

      const vars = {
        cic: params.cic,
        nombreApellidos: params.nombreApellidos,
        date: new Date(dossier.receivedAt),
        expediente: dossier.expedienteNumber,
      };

      const folderName =
        existingConflict && params.confirmReuseExistingFolder
          ? existingConflict.existingFolderName
          : NamingService.buildPatientFolderName(config, vars);

      const originalFileName = NamingService.buildOriginalPdfName(config, vars);
      const signedFileName = NamingService.buildSignedPdfName(config, vars);

      const writeResult = await FileSystemService.writeAndVerifyPdf({
        rootKey: 'patientsRoot',
        subFolderName: folderName,
        fileName: originalFileName,
        bytes: dossier.originalDocument.bytes,
        expectedSha256: dossier.originalDocument.sha256,
        config,
        isDemoMode: dossier.isDemoMode,
      });

      if (!writeResult.success) {
        setErrorMessage(
          writeResult.errorMessage ??
            'No se pudo preparar la carpeta del paciente. Comprueba el acceso e inténtalo de nuevo.'
        );
        setIsPreparingFolder(false);
        return;
      }

      const nowIso = new Date().toISOString();
      const nextDossier: ActiveDossier = {
        ...dossier,
        state: 'SIGNATURE_MANAGEMENT',
        updatedAt: nowIso,
        confirmedNombreApellidos: params.nombreApellidos,
        confirmedCic: params.cic,
        confirmedEntidad: params.entidad,
        humanConfirmedAt: nowIso,
        nonBihotzOverrideConfirmed: params.nonBihotzOverrideConfirmed,
        patientFolderName: folderName,
        preparedOriginalFileName: originalFileName,
        signedFileName,
        folderCreated: !existingConflict,
        folderReused: Boolean(existingConflict),
        folderConflict: existingConflict
          ? { ...existingConflict, confirmedReuse: true }
          : undefined,
        originalSavedSha256: writeResult.verifiedSha256,
        originalStorageAdapter: writeResult.storageAdapter,
        signatureStatus: 'prepared',
        archiveResults: ArchiveService.createInitialArchiveState(
          config,
          folderName,
          signedFileName,
          { receivedAt: dossier.receivedAt },
          dossier.isDemoMode
        ),
      };

      setFolderConflict(null);
      persistDossierState(nextDossier);
    } catch {
      setErrorMessage(
        'Ha ocurrido un problema al preparar la carpeta del paciente. El documento original sigue intacto.'
      );
    } finally {
      setIsPreparingFolder(false);
    }
  };

  // STEP 3: Signature status & receiving signed PDF
  const handleUpdateSignatureStatus = (status: SignatureStatus) => {
    if (!dossier) return;
    const next: ActiveDossier = {
      ...dossier,
      signatureStatus: status,
      signatureSentAt:
        status === 'sent' && !dossier.signatureSentAt
          ? new Date().toISOString()
          : dossier.signatureSentAt,
      updatedAt: new Date().toISOString(),
      incidents:
        status === 'issue'
          ? [...dossier.incidents, 'Incidencia registrada durante el proceso de firma.']
          : dossier.incidents,
    };
    persistDossierState(next);
  };

  const ingestAndVerifySignedPayload = async (
    payloadPromise: Promise<
      ReturnType<typeof DocumentService.ingestBytes> extends Promise<infer R> ? R : never
    >
  ) => {
    if (!dossier) return;
    setErrorMessage(null);
    setIsVerifyingSigned(true);

    try {
      const signedPayload = await payloadPromise;
      const verification = await ValidationService.verifySignedDocument(
        signedPayload,
        dossier,
        config.preferences.language
      );

      const nowIso = new Date().toISOString();
      const next: ActiveDossier = {
        ...dossier,
        updatedAt: nowIso,
        signedAt: verification.matchesCurrentPatient && verification.signatureCandidate ? nowIso : undefined,
        signedDocument: signedPayload,
        signedVerification: verification,
        signatureStatus: verification.matchesCurrentPatient && verification.signatureCandidate ? 'received' : 'issue',
        incidents: verification.matchesCurrentPatient && verification.signatureCandidate
          ? dossier.incidents
          : [
              ...dossier.incidents,
              verification.discrepancies[0] ??
                'El archivo firmado recibido no corresponde al paciente actual.',
            ],
      };
      persistDossierState(next);
    } catch {
      setErrorMessage(
        'No se ha podido leer el PDF firmado seleccionado. Comprueba que es un archivo PDF válido.'
      );
    } finally {
      setIsVerifyingSigned(false);
    }
  };

  const handleUploadSignedFile = (file: File) => {
    void ingestAndVerifySignedPayload(DocumentService.ingestFile(file));
  };

  const handleLoadDemoSignedPdf = (matching: boolean) => {
    if (!dossier) return;
    const gen = async () => {
      const { bytes, fileName } = await DemoGeneratorService.generateSignedDemoPdf(
        dossier,
        matching
      );
      return DocumentService.ingestBytes(bytes, fileName, { isSyntheticDemo: true });
    };
    void ingestAndVerifySignedPayload(gen());
  };

  const handleOpenActivePatientFolder = () => {
    if (!dossier || !dossier.patientFolderName) return;
    void openFolderExplorer({
      rootKey: 'patientsRoot',
      subFolderName: dossier.patientFolderName,
      title: 'Carpeta del paciente',
      fullPath: `${config.folders.patientsRoot}\\${dossier.patientFolderName}`,
      demoFlag: dossier.isDemoMode,
    });
  };

  const handleOpenDestinationFolder = (
    destKey: DestinationKey,
    result: ArchiveDestinationResult
  ) => {
    if (!dossier) return;
    const dailyFolderName = NamingService.buildDailyFolderName(config, {
      receivedAt: dossier.receivedAt,
      signedAt: dossier.signedAt,
      archivedAt: dossier.archivedAt,
    });

    const rootKey =
      destKey === 'patient_folder'
        ? 'patientsRoot'
        : destKey === 'daily_folder'
        ? 'dailyRegister'
        : 'generalArchive';

    const subFolderName =
      destKey === 'patient_folder'
        ? dossier.patientFolderName
        : destKey === 'daily_folder'
        ? dailyFolderName
        : undefined;

    void openFolderExplorer({
      rootKey,
      subFolderName,
      title: result.label,
      fullPath: result.targetDirectoryPath,
      demoFlag: dossier.isDemoMode,
    });
  };

  const handleSaveAndPause = () => {
    if (!dossier) return;
    const paused: ActiveDossier = {
      ...dossier,
      signatureStatus:
        dossier.signatureStatus === 'prepared' ? 'pending' : dossier.signatureStatus,
      updatedAt: new Date().toISOString(),
    };
    persistDossierState(paused);
    setDossier(null);
    setPendingCancelConfirm(false);
    setPausedNotice(
      `La firma del expediente ${paused.expedienteNumber} está pendiente. Puedes continuar desde Historial cuando recibas el documento firmado.`
    );
    setActiveSection('history');
  };

  // STEP 3 -> STEP 4: Transition to archiving & run verified copies
  const handleProceedToArchive = (confirmed: boolean) => {
    if (!dossier || !dossier.signedVerification || !confirmed) return;
    const verifiedDossier = { ...dossier, signedVerification: { ...dossier.signedVerification, confirmedByOperator: !dossier.isDemoMode && confirmed } };
    if (!ValidationService.canArchive(verifiedDossier)) return;
    if (!WorkflowService.canTransition(dossier.state, 'ARCHIVING')) return;

    const archiveStartedAt = new Date().toISOString();
    const freshArchiveState = ArchiveService.createInitialArchiveState(
      config,
      dossier.patientFolderName,
      dossier.signedFileName,
      {
        receivedAt: dossier.receivedAt,
        signedAt: dossier.signedAt,
        archivedAt: archiveStartedAt,
      },
      dossier.isDemoMode
    );

    const next: ActiveDossier = {
      ...verifiedDossier,
      archiveStartedAt,
      state: 'ARCHIVING',
      updatedAt: new Date().toISOString(),
      archiveResults: freshArchiveState,
    };
    persistDossierState(next);
  };

  const handleRunArchiving = async () => {
    if (!dossier || !dossier.signedDocument || isArchivingNow) return;
    if (!ValidationService.canArchive(dossier)) {
      setErrorMessage('Revisa de nuevo el PDF firmado antes de archivar.');
      persistDossierState({ ...dossier, state: 'SIGNATURE_MANAGEMENT', signedVerification: undefined });
      return;
    }
    setIsArchivingNow(true);
    setErrorMessage(null);

    try {
      let workingDossier: ActiveDossier = { ...dossier };

      const { results, allVerified } = await ArchiveService.executePendingCopies(
        workingDossier,
        config,
        (key: DestinationKey, updatedDest) => {
          workingDossier = {
            ...workingDossier,
            archiveResults: {
              ...workingDossier.archiveResults,
              [key]: updatedDest,
            },
          };
          persistDossierState(workingDossier);
        }
      );

      const nowIso = new Date().toISOString();
      const failedMessages = Object.values(results)
        .filter((r) => r.status !== 'verified' && r.errorMessage)
        .map((r) => `${r.label}: ${r.errorMessage}`);

      const finalDossier: ActiveDossier = {
        ...workingDossier,
        archiveResults: results,
        updatedAt: nowIso,
        archivedAt: allVerified ? nowIso : undefined,
        state: allVerified ? 'COMPLETED' : 'ARCHIVING',
        incidents:
          failedMessages.length > 0
            ? [...workingDossier.incidents, failedMessages[0]]
            : workingDossier.incidents,
      };

      persistDossierState(finalDossier);
    } catch {
      setErrorMessage("No se pudo completar el archivado. Comprueba los destinos y reintenta.");
    } finally {
      setIsArchivingNow(false);
    }
  };

  const handleStartNewProcedure = () => {
    activeOperationTokenRef.current += 1;
    if (dossier) {
      void AuditService.deleteRecoverableDossier(dossier.id);
    }
    setDossier(null);
    setAnalysisProgress(null);
    setErrorMessage(null);
    setFolderConflict(null);
    setPendingCancelConfirm(false);
    setPausedNotice(null);
    setActiveSection('workflow');
  };

  const handleRequestAbandonProcess = () => {
    // Immediate abandon if still analyzing; otherwise confirm cleanly if enabled
    if (dossier?.state === 'ANALYZING') {
      handleStartNewProcedure();
      return;
    }
    if (config.preferences.requireConfirmationOnStepChange && !pendingCancelConfirm) {
      setPendingCancelConfirm(true);
      return;
    }
    handleStartNewProcedure();
  };

  const handleResumeHistoryEntry = async (id: string) => {
    if (dossier && dossier.id === id) {
      setActiveSection('workflow');
      return;
    }
    if (hasActiveDossier) return;

    const recovered = await AuditService.loadRecoverableDossier(id);
    if (recovered) {
      setDossier(recovered);
      setIsDemoMode(recovered.isDemoMode);
      setPausedNotice(null);
      setErrorMessage(null);
      setActiveSection('workflow');
    } else {
      setErrorMessage(
        'No se ha podido recuperar el documento temporal de este expediente. Vuelve a importar el volante si es necesario.'
      );
      setActiveSection('workflow');
    }
  };

  const handleDeleteHistoryEntry = (id: string) => {
    const updated = AuditService.removeHistoryEntry(id);
    setHistory(updated);
  };

  const currentStage = WorkflowService.getStageForState(dossier?.state ?? 'IDLE');
  const isCompleted = dossier?.state === 'COMPLETED';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FA] text-[#111D21]">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isDemoMode={isDemoMode}
        onToggleDemoMode={handleToggleDemoMode}
        hasActiveDossier={hasActiveDossier}
        t={t}
      />

      {/* Permanent 4-stage progress stepper on the main workflow section */}
      {activeSection === 'workflow' && (
        <ProgressStepper
          currentStage={currentStage}
          isCompleted={isCompleted}
          isDemoMode={isDemoMode}
          expedienteNumber={dossier?.expedienteNumber}
          canAbandon={hasActiveDossier}
          onAbandon={handleRequestAbandonProcess}
          t={t}
        />
      )}

      {/* Clean inline banner when user navigates to History/Settings while an active dossier exists */}
      {activeSection !== 'workflow' && hasActiveDossier && dossier && (
        <div className="bg-[#EFF7F7] border-b border-[#B2D7D8]">
          <div className="max-w-[1480px] mx-auto px-8 py-3 flex items-center justify-between gap-4 text-[14px] text-[#0B4A4E]">
            <span>
              Tienes una tramitación en curso ({dossier.expedienteNumber}
              {dossier.confirmedCic ? ` · CIC ${dossier.confirmedCic}` : ''}). Solo se tramita un documento cada vez.
            </span>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveSection('workflow')}
                className="h-8 px-3.5 rounded-md bg-[#0F5E63] text-white text-[13px] font-semibold whitespace-nowrap shrink-0"
              >
                {t.common.resumeActive}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('workflow');
                  setPendingCancelConfirm(true);
                }}
                className="h-8 px-3 rounded-md border border-[#FECACA] bg-white text-[#B91C1C] text-[13px] font-medium whitespace-nowrap shrink-0"
              >
                Abandonar proceso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paused confirmation notice in History */}
      {pausedNotice && activeSection === 'history' && (
        <div className="max-w-[1160px] w-full mx-auto px-8 pt-6">
          <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] text-[14px] text-[#92400E] flex items-center justify-between gap-4">
            <span>{pausedNotice}</span>
            <button
              type="button"
              onClick={() => setPausedNotice(null)}
              className="text-[13px] font-semibold underline shrink-0"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking Abandon Process Confirmation Strip */}
      {pendingCancelConfirm && activeSection === 'workflow' && (
        <div className="max-w-[1160px] w-full mx-auto px-8 pt-6">
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-[14px] text-[#991B1B]">
              <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626]" />
              <span>
                ¿Seguro que deseas abandonar este proceso? Se limpiarán los datos temporales del documento actual y volverás al inicio.
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setPendingCancelConfirm(false)}
                className="h-9 px-4 rounded-lg border border-[#CBD5DA] bg-white text-[#23373E] text-[13px] font-medium"
              >
                Seguir tramitando
              </button>
              <button
                type="button"
                onClick={handleStartNewProcedure}
                className="h-9 px-4 rounded-lg bg-[#B91C1C] text-white text-[13px] font-semibold"
              >
                Sí, abandonar proceso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1">
        {activeSection === 'workflow' && (
          <>
            {(!dossier || dossier.state === 'IDLE' || dossier.state === 'ANALYZING') && (
              <StepReceiveDocument
                isAnalyzing={dossier?.state === 'ANALYZING'}
                analysisProgress={analysisProgress}
                errorMessage={errorMessage}
                isDemoMode={isDemoMode}
                config={config}
                todayFolderStatus={todayFolderStatus}
                onCreateTodayFolder={() => void handleCreateTodayFolder()}
                onOpenTodayFolder={handleOpenTodayFolder}
                onAbandonAnalysis={handleStartNewProcedure}
                onSelectFile={handleSelectRealFile}
                onSelectDemoScenario={handleSelectDemoScenario}
                onError={(msg) => setErrorMessage(msg)}
                t={t}
              />
            )}

            {dossier &&
              (dossier.state === 'IDENTIFY_REVIEW' ||
                dossier.state === 'PREPARING_FOLDER') && (
                <StepIdentifyReview
                  dossier={dossier}
                  config={config}
                  isPreparing={isPreparingFolder}
                  folderConflict={folderConflict}
                  errorMessage={errorMessage}
                  onConfirmAndPrepare={(params) => void handleConfirmAndPrepare(params)}
                  onDismissConflict={() => setFolderConflict(null)}
                  onCancelDossier={handleRequestAbandonProcess}
                  t={t}
                />
              )}

            {dossier && dossier.state === 'SIGNATURE_MANAGEMENT' && (
              <StepSignatureManagement
                dossier={dossier}
                config={config}
                isVerifyingSigned={isVerifyingSigned}
                errorMessage={errorMessage}
                onUpdateSignatureStatus={handleUpdateSignatureStatus}
                onUploadSignedFile={handleUploadSignedFile}
                onLoadDemoSignedPdf={handleLoadDemoSignedPdf}
                onOpenPatientFolder={handleOpenActivePatientFolder}
                onProceedToArchive={handleProceedToArchive}
                onSaveAndPause={handleSaveAndPause}
                onAbandonDossier={handleRequestAbandonProcess}
                t={t}
              />
            )}

            {dossier &&
              (dossier.state === 'ARCHIVING' || dossier.state === 'COMPLETED') && (
                <StepArchiveAndFinish
                  dossier={dossier}
                  config={config}
                  isArchivingNow={isArchivingNow}
                  onRunArchiving={() => void handleRunArchiving()}
                  onOpenDestinationFolder={handleOpenDestinationFolder}
                  onStartNewProcedure={handleStartNewProcedure}
                  onAbandonDossier={handleRequestAbandonProcess}
                  t={t}
                />
              )}
          </>
        )}

        {activeSection === 'history' && (
          <HistoryView
            entries={history}
            hasActiveDossier={hasActiveDossier}
            activeDossierId={dossier?.id}
            onResumeEntry={(id) => void handleResumeHistoryEntry(id)}
            onDeleteEntry={handleDeleteHistoryEntry}
            onStartNewFromEmpty={() => setActiveSection('workflow')}
            t={t}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            config={config}
            isDemoMode={isDemoMode}
            onUpdateConfig={handleUpdateConfig}
            t={t}
          />
        )}
      </main>

      {/* Shared Folder Explorer Modal for opening any created folder */}
      {folderModalData && (
        <FolderExplorerModal
          data={folderModalData}
          onClose={() => setFolderModalData(null)}
        />
      )}

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-[#E6ECEE] bg-white mt-auto">
        <div className="max-w-[1480px] mx-auto px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#647880]">
          <span>
            BIHOTZ · {t.appSubtitle}
          </span>
          <span>{t.common.nonOfficialNotice}</span>
        </div>
      </footer>
    </div>
  );
}
