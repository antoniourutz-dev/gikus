# GIKUS PORTABLE-01
Objetivo: un único GIKUS-Portable.exe para Windows x64, sin asistente de instalación ni Node/Python/Java en el equipo de destino. Electron empaqueta el navegador y las dependencias de OCR español/euskera.
 
## Compilación (equipo de desarrollo Windows)
```powershell
npm ci --legacy-peer-deps
npm run lint
npm test
npm run portable:win
```
Salida prevista: release/GIKUS-Portable.exe. La primera compilación requiere acceso a los paquetes y binarios de Electron. El ejecutable se autoextrae temporalmente al arrancar; no es una instalación convencional. No requiere privilegios administrativos. La firma de código organizativa no está configurada: Windows puede bloquear ejecutables no aprobados.

## Uso
Abrir el exe, seleccionar los tres destinos físicos distintos (autorización por sesión), configurar URL HTTPS corporativa de firma, tramitar un PDF. Firma asistida en navegador externo; requiere conexión a la plataforma de firma. Resto local. La configuración, historial administrativo y recuperación pendiente (incluye PDF) se guardan en el perfil local de Windows, no junto al exe; no se garantiza cifrado propio. Deben emplearse los controles del equipo corporativo. No es una aplicación sin rastros.
 
La escritura nativa publica archivos completos mediante enlace duro exclusivo, rechaza sobrescrituras y comprueba SHA-256. Los destinos deben soportar enlaces duros (p. ej., NTFS); validar cada recurso de red. No usar con pacientes reales hasta verificar ejecución Windows, OCR desconectado, permisos, carpetas de red, cierre/reinicio, recuperación de pendientes, plataforma de firma y política de seguridad corporativa. No hay validación criptográfica de firma por esta fase. 
