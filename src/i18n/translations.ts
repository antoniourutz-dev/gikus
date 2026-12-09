import type { LanguageCode } from '../types/bihotz';

export interface Translations {
  appSubtitle: string;
  nav: {
    newProcedure: string;
    history: string;
    settings: string;
    demoMode: string;
    exitDemoMode: string;
  };
  stages: {
    receive: string;
    identify: string;
    signature: string;
    archive: string;
  };
  demoBanner: {
    title: string;
    subtitle: string;
  };
  receive: {
    title: string;
    subtitle: string;
    dropzoneTitle: string;
    dropzoneHint: string;
    selectDocument: string;
    openEmail: string;
    outlookReadyNote: string;
    onlyPdfError: string;
    singleFileError: string;
    analyzingSteps: {
      reading: string;
      identifyingPatient: string;
      locatingCic: string;
      checkingEntity: string;
      runningOcr: string;
    };
    demoDrawerTitle: string;
    demoDrawerSubtitle: string;
  };
  identify: {
    title: string;
    subtitle: string;
    patientNameLabel: string;
    patientNamePlaceholder: string;
    cicLabel: string;
    cicPlaceholder: string;
    cicHelper: string;
    entityLabel: string;
    statusIdentified: string;
    statusReview: string;
    statusNotFound: string;
    nonBihotzTitle: string;
    nonBihotzMessage: string;
    nonBihotzConfirmCheck: string;
    previewTitle: string;
    folderPreviewLabel: string;
    filePreviewLabel: string;
    confirmButton: string;
    cancelButton: string;
    conflictTitle: string;
    conflictSamePatient: string;
    conflictDifferentPatient: string;
    conflictReuseButton: string;
    conflictReviewButton: string;
  };
  signature: {
    title: string;
    subtitle: string;
    openPlatform: string;
    folderCreatedConfirm: string;
    folderReusedConfirm: string;
    statusLabel: string;
    statuses: {
      prepared: string;
      sent: string;
      pending: string;
      received: string;
      issue: string;
    };
    receiveSignedTitle: string;
    receiveSignedSubtitle: string;
    selectSignedPdf: string;
    dropSignedHere: string;
    compareToggle: string;
    verifyTitle: string;
    checkReceived: string;
    checkPatientMatch: string;
    checkElectronicSig: string;
    proceedToArchive: string;
    saveAndPause: string;
  };
  archive: {
    title: string;
    subtitle: string;
    startArchiving: string;
    retryFailed: string;
    completedTitle: string;
    completedSubtitle: string;
    destPatient: string;
    destDaily: string;
    destGeneral: string;
    openFolder: string;
    newProcedureButton: string;
    integrityOk: string;
    integrityPending: string;
  };
  history: {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptySubtitle: string;
    resumeButton: string;
    privacyNote: string;
  };
  settings: {
    title: string;
    subtitle: string;
    checkConfig: string;
    tabs: {
      folders: string;
      naming: string;
      signature: string;
      email: string;
      preferences: string;
    };
  };
  common: {
    activeBlockedTitle: string;
    activeBlockedMessage: string;
    resumeActive: string;
    discardActive: string;
    nonOfficialNotice: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  es: {
    appSubtitle: 'Asistente de tramitación documental',
    nav: {
      newProcedure: 'Nueva tramitación',
      history: 'Historial',
      settings: 'Configuración',
      demoMode: 'Modo demostración',
      exitDemoMode: 'Salir de demostración',
    },
    stages: {
      receive: 'Recibir documento',
      identify: 'Identificar y preparar',
      signature: 'Gestionar firma',
      archive: 'Archivar y finalizar',
    },
    demoBanner: {
      title: 'Modo demostración activo',
      subtitle:
        'Las operaciones se ejecutan en un entorno aislado con datos sintéticos. No se modifican carpetas reales ni se utilizan pacientes reales.',
    },
    receive: {
      title: 'Tramitar un nuevo volante BIHOTZ',
      subtitle: 'Selecciona el documento recibido para comenzar la tramitación.',
      dropzoneTitle: 'Arrastra y suelta aquí el volante en PDF',
      dropzoneHint: 'Un único archivo PDF por tramitación. Procesamiento local en tu equipo.',
      selectDocument: 'Seleccionar documento',
      openEmail: 'Abrir correo electrónico',
      outlookReadyNote:
        'Preparado para importar adjuntos directamente desde Outlook cuando la integración local esté habilitada.',
      onlyPdfError: 'Solo se admiten documentos en formato PDF. Selecciona un archivo .pdf.',
      singleFileError: 'Solo puede tramitarse un documento cada vez. Selecciona un único archivo PDF.',
      analyzingSteps: {
        reading: 'Leyendo el documento…',
        identifyingPatient: 'Identificando al paciente…',
        locatingCic: 'Localizando el número CIC…',
        checkingEntity: 'Comprobando el destino de derivación…',
        runningOcr: 'Reconociendo texto de documento escaneado…',
      },
      demoDrawerTitle: 'Documentos sintéticos de prueba',
      demoDrawerSubtitle:
        'Elige un volante ficticio para probar todo el flujo, incluido OCR local y detección de incidencias.',
    },
    identify: {
      title: 'Comprueba los datos del paciente',
      subtitle: 'Revisa los datos detectados en el documento antes de crear la carpeta y preparar el archivo.',
      patientNameLabel: 'Nombre y apellidos',
      patientNamePlaceholder: 'Escribe el nombre y apellidos completos',
      cicLabel: 'Número CIC',
      cicPlaceholder: 'Ej. 000123456',
      cicHelper: 'Se conservan siempre los ceros iniciales. No introducir el número TIS.',
      entityLabel: 'Entidad de derivación detectada',
      statusIdentified: 'Datos identificados',
      statusReview: 'Revisión necesaria',
      statusNotFound: 'No se ha podido identificar el campo',
      nonBihotzTitle: 'La derivación no corresponde a BIHOTZ',
      nonBihotzMessage:
        'Se ha detenido la preparación automática porque el documento no identifica a BIHOTZ como entidad de derivación. Comprueba el volante antes de continuar.',
      nonBihotzConfirmCheck:
        'He revisado el volante original y confirmo expresamente que debe tramitarse en BIHOTZ.',
      previewTitle: 'Vista previa de preparación',
      folderPreviewLabel: 'Carpeta del paciente',
      filePreviewLabel: 'Archivo original preparado',
      confirmButton: 'Confirmar datos y continuar',
      cancelButton: 'Cancelar tramitación',
      conflictTitle: 'Este paciente ya tiene una carpeta',
      conflictSamePatient:
        'Ya existe una carpeta con este mismo CIC y nombre coincidente. Comprueba que corresponde al mismo paciente para reutilizarla sin sobrescribir archivos.',
      conflictDifferentPatient:
        'Atención: ya existe una carpeta con el mismo CIC pero con un nombre diferente. Revisa el CIC antes de continuar para evitar mezclar expedientes.',
      conflictReuseButton: 'Confirmar y reutilizar carpeta existente',
      conflictReviewButton: 'Revisar el CIC',
    },
    signature: {
      title: 'Enviar documento a firma',
      subtitle: 'Envía el documento preparado mediante la plataforma de firma autorizada y adjunta aquí el PDF firmado cuando esté disponible.',
      openPlatform: 'Abrir plataforma de firma',
      folderCreatedConfirm: 'Carpeta del paciente creada correctamente.',
      folderReusedConfirm: 'Carpeta existente del paciente vinculada sin sobrescribir archivos.',
      statusLabel: 'Estado de la firma',
      statuses: {
        prepared: 'Preparado para enviar',
        sent: 'Enviado a firma',
        pending: 'Pendiente de firma',
        received: 'Documento firmado recibido',
        issue: 'Incidencia en la firma',
      },
      receiveSignedTitle: 'Recibir documento firmado',
      receiveSignedSubtitle:
        'Cuando descargues el PDF firmado desde la plataforma, selecciónalo o arrástralo aquí para comprobarlo.',
      selectSignedPdf: 'Seleccionar PDF firmado',
      dropSignedHere: 'Arrastra aquí el PDF firmado',
      compareToggle: 'Comparar original y firmado',
      verifyTitle: 'Comprobación del documento recibido',
      checkReceived: 'Documento recibido',
      checkPatientMatch: 'Correspondencia con el paciente actual',
      checkElectronicSig: 'Validación técnica de firma electrónica',
      proceedToArchive: 'Archivar documento firmado',
      saveAndPause: 'Guardar como pendiente',
    },
    archive: {
      title: 'Archivar en los tres destinos',
      subtitle: 'Se copiará el PDF firmado de forma independiente en cada ubicación y se verificará su integridad.',
      startArchiving: 'Iniciar archivado verificado',
      retryFailed: 'Reintentar destinos pendientes',
      completedTitle: 'Tramitación completada',
      completedSubtitle: 'El volante BIHOTZ se ha archivado correctamente.',
      destPatient: 'Carpeta del paciente',
      destDaily: 'Carpeta del día',
      destGeneral: 'Archivo general',
      openFolder: 'Abrir carpeta',
      newProcedureButton: 'Tramitar otro volante',
      integrityOk: 'Integridad comprobada',
      integrityPending: 'Pendiente de comprobación',
    },
    history: {
      title: 'Historial de tramitaciones',
      subtitle: 'Registro administrativo mínimo para seguimiento y recuperación de expedientes pendientes.',
      emptyTitle: 'No hay tramitaciones registradas todavía',
      emptySubtitle: 'Cuando inicies o completes una tramitación, aparecerá aquí con su estado y destinos.',
      resumeButton: 'Recuperar tramitación',
      privacyNote:
        'Por privacidad sanitaria, el historial no almacena datos clínicos, teléfonos, TIS ni fechas de nacimiento.',
    },
    settings: {
      title: 'Configuración',
      subtitle: 'Ajusta rutas de carpetas, plantillas de nomenclatura, plataforma de firma y preferencias visuales.',
      checkConfig: 'Comprobar configuración',
      tabs: {
        folders: 'Carpetas',
        naming: 'Nomenclatura',
        signature: 'Firma',
        email: 'Correo electrónico',
        preferences: 'Preferencias',
      },
    },
    common: {
      activeBlockedTitle: 'Existe una tramitación en curso',
      activeBlockedMessage:
        'Solo se tramita un documento cada vez para evitar errores de archivo. Finaliza o descarta el expediente activo antes de iniciar otro.',
      resumeActive: 'Continuar tramitación activa',
      discardActive: 'Descartar expediente',
      nonOfficialNotice:
        'Herramienta administrativa independiente de uso local. No es un producto oficial de Osakidetza.',
    },
  },
  eu: {
    appSubtitle: 'Dokumentuak izapidetzeko laguntzailea',
    nav: {
      newProcedure: 'Izapide berria',
      history: 'Historia',
      settings: 'Ezarpenak',
      demoMode: 'Demo modua',
      exitDemoMode: 'Irten demo modutik',
    },
    stages: {
      receive: 'Dokumentua jaso',
      identify: 'Identifikatu eta prestatu',
      signature: 'Sinadura kudeatu',
      archive: 'Artxibatu eta amaitu',
    },
    demoBanner: {
      title: 'Demo modua aktibatuta dago',
      subtitle:
        'Eragiketak ingurune isolatuan egiten dira datu sintetikoekin. Ez da benetako karpetarik aldatzen eta ez da benetako pazienterik erabiltzen.',
    },
    receive: {
      title: 'BIHOTZ bolante berri bat izapidetu',
      subtitle: 'Hautatu jasotako dokumentua izapidea hasteko.',
      dropzoneTitle: 'Arrastatu eta jaregin hemen PDF bolantea',
      dropzoneHint: 'Izapide bakoitzeko PDF bakarra. Prozesamendu lokala zure ordenagailuan.',
      selectDocument: 'Dokumentua hautatu',
      openEmail: 'Posta elektronikoa ireki',
      outlookReadyNote:
        'Outlook-eko eranskinak zuzenean inportatzeko prest dago integrazio lokala gaitzen denean.',
      onlyPdfError: 'PDF formatuko dokumentuak soilik onartzen dira. Hautatu .pdf fitxategi bat.',
      singleFileError: 'Aldi berean dokumentu bakarra izapide daiteke. Hautatu PDF fitxategi bakarra.',
      analyzingSteps: {
        reading: 'Dokumentua irakurtzen…',
        identifyingPatient: 'Pazientea identifikatzen…',
        locatingCic: 'CIC zenbakia bilatzen…',
        checkingEntity: 'Deribazio-erakundea egiaztatzen…',
        runningOcr: 'Eskaneatutako dokumentuaren testua irakurtzen…',
      },
      demoDrawerTitle: 'Probako dokumentu sintetikoak',
      demoDrawerSubtitle:
        'Aukeratu fikziozko bolante bat prozesu osoa probatzeko, OCR lokala eta gorabeherak barne.',
    },
    identify: {
      title: 'Egiaztatu pazientearen datuak',
      subtitle: 'Berrikusi dokumentuan atzemandako datuak karpeta sortu eta fitxategia prestatu aurretik.',
      patientNameLabel: 'Izen-abizenak',
      patientNamePlaceholder: 'Idatzi izen-abizen osoak',
      cicLabel: 'CIC zenbakia',
      cicPlaceholder: 'Adib. 000123456',
      cicHelper: 'Hasierako zeroak beti gordetzen dira. Ez sartu TIS zenbakia.',
      entityLabel: 'Atzemandako deribazio-erakundea',
      statusIdentified: 'Datuak identifikatuta',
      statusReview: 'Berrikuspena beharrezkoa',
      statusNotFound: 'Ezin izan da eremua identifikatu',
      nonBihotzTitle: 'Deribazioa ez dagokio BIHOTZ-i',
      nonBihotzMessage:
        'Prestatze automatikoa gelditu da dokumentuak ez duelako BIHOTZ identifikatzen deribazio-erakunde gisa. Egiaztatu bolantea jarraitu aurretik.',
      nonBihotzConfirmCheck:
        'Jatorrizko bolantea berrikusi dut eta BIHOTZ-en izapidetu behar dela berresten dut.',
      previewTitle: 'Prestatzearen aurrebista',
      folderPreviewLabel: 'Pazientearen karpeta',
      filePreviewLabel: 'Prestatutako jatorrizko fitxategia',
      confirmButton: 'Datuak berretsi eta jarraitu',
      cancelButton: 'Izapidea bertan behera utzi',
      conflictTitle: 'Paziente honek badu karpeta bat',
      conflictSamePatient:
        'CIC eta izen bera duen karpeta bat badago. Egiaztatu paziente bera dela, fitxategiak gainidatzi gabe berrerabiltzeko.',
      conflictDifferentPatient:
        'Kontuz: CIC bera baina izen desberdina duen karpeta bat badago. Berrikusi CIC zenbakia jarraitu aurretik.',
      conflictReuseButton: 'Berretsi eta lehendik dagoen karpeta erabili',
      conflictReviewButton: 'CIC zenbakia berrikusi',
    },
    signature: {
      title: 'Dokumentua sinatzera bidali',
      subtitle: 'Bidali prestatutako dokumentua baimendutako sinadura-plataformaren bidez eta erantsi hemen sinatutako PDFa jasotzean.',
      openPlatform: 'Sinadura-plataforma ireki',
      folderCreatedConfirm: 'Pazientearen karpeta zuzen sortu da.',
      folderReusedConfirm: 'Lehendik zegoen pazientearen karpeta lotu da fitxategiak gainidatzi gabe.',
      statusLabel: 'Sinaduraren egoera',
      statuses: {
        prepared: 'Bidaltzeko prest',
        sent: 'Sinatzera bidalia',
        pending: 'Sinatzeko zain',
        received: 'Sinatutako dokumentua jasota',
        issue: 'Gorabehera sinaduran',
      },
      receiveSignedTitle: 'Sinatutako dokumentua jaso',
      receiveSignedSubtitle:
        'Sinatutako PDFa deskargatzean, hautatu edo arrastatu hona egiaztatzeko.',
      selectSignedPdf: 'Sinatutako PDFa hautatu',
      dropSignedHere: 'Arrastatu hona sinatutako PDFa',
      compareToggle: 'Jatorrizkoa eta sinatua alderatu',
      verifyTitle: 'Jasotako dokumentuaren egiaztapena',
      checkReceived: 'Dokumentua jasota',
      checkPatientMatch: 'Uneko pazientearekin bat dator',
      checkElectronicSig: 'Sinadura elektronikoaren balidazio teknikoa',
      proceedToArchive: 'Sinatutako dokumentua artxibatu',
      saveAndPause: 'Zain gisa gorde',
    },
    archive: {
      title: 'Hiru kokapenetan artxibatu',
      subtitle: 'Sinatutako PDFa independenteki kopiatuko da kokapen bakoitzean eta osotasuna egiaztatuko da.',
      startArchiving: 'Artxibatze egiaztatua hasi',
      retryFailed: 'Zain dauden kokapenak berriz saiatu',
      completedTitle: 'Izapidea osatuta',
      completedSubtitle: 'BIHOTZ bolantea zuzen artxibatu da.',
      destPatient: 'Pazientearen karpeta',
      destDaily: 'Eguneko karpeta',
      destGeneral: 'Artxibo orokorra',
      openFolder: 'Karpeta ireki',
      newProcedureButton: 'Beste bolante bat izapidetu',
      integrityOk: 'Osotasuna egiaztatuta',
      integrityPending: 'Egiaztatzeko zain',
    },
    history: {
      title: 'Izapideen historia',
      subtitle: 'Jarraipenerako eta zain dauden espedienteak berreskuratzeko gutxieneko erregistro administratiboa.',
      emptyTitle: 'Oraindik ez dago izapiderik erregistratuta',
      emptySubtitle: 'Izapide bat hasi edo amaitzean, hemen agertuko da bere egoerarekin.',
      resumeButton: 'Izapidea berreskuratu',
      privacyNote:
        'Osasun-pribatutasunagatik, historiak ez du datu klinikorik, telefonorik, TISik edo jaiotegunik gordetzen.',
    },
    settings: {
      title: 'Ezarpenak',
      subtitle: 'Egokitu karpeten bideak, izendapen-txantiloiak, sinadura-plataforma eta lehentasun bisualak.',
      checkConfig: 'Ezarpenak egiaztatu',
      tabs: {
        folders: 'Karpetak',
        naming: 'Izendapena',
        signature: 'Sinadura',
        email: 'Posta elektronikoa',
        preferences: 'Lehentasunak',
      },
    },
    common: {
      activeBlockedTitle: 'Izapide bat abian dago',
      activeBlockedMessage:
        'Akatsak saihesteko dokumentu bakarra izapidetzen da aldi berean. Amaitu edo baztertu uneko espedientea beste bat hasi aurretik.',
      resumeActive: 'Abian dagoen izapidearekin jarraitu',
      discardActive: 'Espedientea baztertu',
      nonOfficialNotice:
        'Erabilera lokaleko laguntzaile administratibo independentea. Ez da Osakidetzaren produktu ofiziala.',
    },
  },
};

export function getTranslations(lang: LanguageCode): Translations {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.es;
}
