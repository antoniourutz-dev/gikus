# GIKUS UX-01 — flujo administrativo

Base: QA-01. No cambia el motor de extracción, las reglas de identidad ni las comprobaciones de integridad.

## Operativa
- Inicio real por defecto: seleccionar o arrastrar un PDF; si faltan las tres carpetas autorizadas, indicación de configuración. Demostración accesible en Configuración, con datos ficticios.
- Lectura y paso automático a revisión. Cabecera y campos enfrentados en escritorio, visor compacto con desplazamiento y zoom, datos corregibles e instrucciones sobre incidencias.
- Confirmación humana obligatoria antes de crear/reutilizar la carpeta y preparar el original. La reutilización de una carpeta existente conserva su confirmación.
- Firma asistida: instrucciones numeradas, sin selector técnico de estado; abrir la plataforma no equivale a enviar el documento. La URL de ejemplo no se ofrece como destino real.
- Recepción de un solo PDF firmado, resultado visible, confirmación corporativa obligatoria en modo real. El botón Guardar en las tres carpetas inicia el archivado automáticamente, sin un segundo clic.
- No se reintenta automáticamente una incidencia ni una tramitación recuperada; se solicita acción del operador. No se abandona un proceso mientras copia o verifica. Al completar se ofrece tramitar otro volante.

## Lectura del PDF
PDF.js extrae texto y posiciones. Cuando se detecta un escaneado, Tesseract.js reconoce texto en las primeras tres páginas. La extracción por etiquetas busca nombre, CIC (como texto, con ceros iniciales) y entidad de derivación; los campos ambiguos requieren revisión. Los componentes OCR aún pueden descargarse desde Internet. No se envían documentos a servicios de IA. La capacidad offline integral y las muestras representativas siguen pendientes.

## Verificaciones
- npm run lint; npm test (16 QA-01 + 4 pruebas de renderizado estático UX); npm run build.
- Pendiente: prueba interactiva en Windows/Chrome o Edge, permisos, zoom real, navegación por teclado, traducciones de los nuevos textos y firma con plataforma corporativa y muestras sintéticas.
- UX-01 no certifica el uso en producción ni integra el correo o la firma automáticamente. No se ha modificado la rama principal.
