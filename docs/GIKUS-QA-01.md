# GIKUS QA-01 — Consolidación del motor documental

## Cambios
- CIC limitado a su campo, conserva ceros, no toma TIS ni selecciona entre valores contradictorios.
- Nombre ambiguo y entidad fuera del campo de derivación no identificados como válidos.
- Separación estricta de demostración y operaciones reales; falta de autorización implica error.
- Identificación estricta de la copia recibida; rechaza el original, otros pacientes y copias sin estructura incremental compatible.
- La firma estructural nunca equivale a validación criptográfica. El operador debe verificar la firma y el expediente en la plataforma/validador corporativo antes de archivar en modo real.
- Reintentos idempotentes: se comprueba la huella de las copias existentes y no se sobrescribe contenido distinto. La fecha de archivado se fija al comenzar la fase; se guarda el avance por destino.
- El modo demostración admite exclusivamente PDF sintéticos generados por la aplicación.

## Pruebas
`npm test`: 16 pruebas de regresión aisladas con datos ficticios y dobles de la API de archivos. `npm run lint` y `npm run build` superados en el entorno de revisión. La instalación npm de la base requirió `--legacy-peer-deps` por el conflicto preexistente Vite/esbuild.

## Límites / próximos pasos
No es una versión autorizada para documentación real. No se ha validado una firma PAdES real ni la cadena de certificados, ni el comportamiento de una plataforma corporativa concreta. El control conservador de revisiones incrementales puede rechazar firmas que reserialicen el PDF; no relajar sin verificar con muestras sintéticas autorizadas. Pendientes: pruebas completas de navegador, OCR y recursos offline, instalación Windows, permisos/rutas corporativas persistentes y almacenamiento temporal protegido, integración de correo y firma. No usar datos de pacientes en pruebas ni en GitHub.
