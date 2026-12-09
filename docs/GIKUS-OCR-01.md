# GIKUS OCR-01 — reconocimiento local

Base: UX-01, que ya incluye QA-01. No cambia la firma, el archivador ni los requisitos de confirmación.

## Extracción
- Lectura digital con PDF.js. Agrupación por posición y altura de la palabra. Zonas delimitadas por etiquetas: nombre, CIC, TIS, N.A.S.S., fecha y entidad. No se asigna un número distante a un CIC vacío ni se toma un identificador de otra fila cuando existen coordenadas.
- Nombres Unicode NFC, tildes, guiones y apóstrofos; no se corrigen por diccionario.
- OCR de hasta las tres primeras páginas, con renderizado en escala 3 (limitado a 12 megapíxeles). Tesseract 7 con modelos locales spa+eus y bloques/rectángulos habilitados. El umbral 75 es una regla prudente sobre confianza del motor, no una probabilidad calibrada.
- PDF con texto parcial también activa OCR. No se sustituye un conflicto ni se elige entre resultados contradictorios.
- El rectángulo se obtiene de las palabras del campo; si PDF.js devuelve una línea entera indivisible, no se dibuja un resaltado presuntamente exacto.
- Las dudas conservan la revisión manual; el archivado sigue sujeto a las reglas de QA-01.

## Recursos locales
`npm install --legacy-peer-deps` instala las dependencias, incluidos los modelos lingüísticos fijados. `npm run dev`, `npm test` y `npm run build` preparan recursos de OCR y PDF desde node_modules; la compilación los incorpora en dist/local-assets. No requiere CDN en tiempo de ejecución. Se retiran las fuentes de Google del HTML. La descarga de npm es una tarea de construcción, no de lectura de pacientes. La firma corporativa es una operación separada y puede requerir conexión.

## Pruebas
25 pruebas, incluyendo reconocimiento real de una imagen ficticia mediante Tesseract en Node con los dos modelos locales, nombres compuestos, zonas, confianza insuficiente, TIS/NASS, discrepancias y regresión QA/UX. Lint y build correctos. No se han probado PDFs de pacientes, ni se ha podido ejecutar Chromium en este entorno (falta el binario real). Pendiente comprobación interactiva en Windows, contraste/rotación de escaneos representativos y validación offline de extremo a extremo con red bloqueada.

## Siguiente fase: GIKUS DESKTOP-01
Empaquetar como aplicación de Windows, con instalador .exe y opcionalmente portable. Propuesta: Electron con renderer aislado (contextIsolation, sandbox, sin nodeIntegration), preload limitado y API IPC tipada para selección de carpetas, creación/copia y verificación SHA-256. Mantener el núcleo del archivador; reemplazar el adaptador de navegador por uno nativo que compruebe rutas, no sobrescriba y no siga enlaces fuera de destinos autorizados. Servir recursos desde origen local seguro, bloquear navegación/red no necesaria y abrir la plataforma corporativa en el navegador del sistema. Persistir configuración local sin documentos clínicos en servicios externos; revisar recuperación temporal y permisos de Windows. Validar instalador y portátil en un equipo Windows sin Internet con ejemplos sintéticos. No se ha generado ni firmado un ejecutable en OCR-01.
