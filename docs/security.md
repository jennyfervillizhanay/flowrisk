# Seguridad y despliegue

## Controles locales

- Contraseñas Argon2id y credencial inicial aleatoria en `.local/access.json`, permisos 600. `.env` y `.local` no se rastrean.
- Cookies HttpOnly, SameSite Strict, caducidad de ocho horas. PostgreSQL guarda únicamente el hash SHA-256 del token aleatorio de sesión. El frontend conserva el token CSRF en memoria; no utiliza localStorage para sesiones.
- Cambios con token CSRF asociado a sesión; comprobación de Origin cuando se envía. Mismo origen mediante proxy. Sin CORS abierto.
- Límites de 10 intentos de login por 15 minutos y 300 solicitudes de API por minuto/IP. Las suites API y E2E arrancan procesos de prueba separados para no consumir conjuntamente el cupo de un usuario; los límites no se deshabilitan en las pruebas.
- Permisos y alcance de espacio aplicados en servidor. Validación Zod y consultas Prisma parametrizadas. Auditoría en transacciones empresariales; no expone hashes ni credenciales.
- Cabeceras Helmet. React escapa texto procedente del usuario. Avatar: hasta 250 KB, PNG/JPEG/WebP, decodificación con Sharp, límite de 16 megapíxeles y reescritura WebP sin metadatos. No se aceptan SVG de usuarios.
- Importaciones: hasta 100 filas y 300 KB. XLSX inspecciona el directorio ZIP antes de descomprimir; rechaza ZIP64, más de 200 entradas, entradas de más de 5 MB o más de 10 MB totales. No ejecuta fórmulas del libro.
- CSV y textos XLSX con prefijo de seguridad si empiezan por un carácter de fórmula. Fechas e importes se exportan como tipos propios. Límites de tamaño en proxy y API.

## Dependencias

Prisma 7.10.1 usa el adaptador PostgreSQL y evita depender del motor binario en ejecución normal. La CLI requiere OpenSSL en la imagen de migraciones. Se fijan versiones en package-lock.json. Los overrides de effect, glob, minimatch y uuid sustituyen transitivas con avisos de seguridad; las pruebas cubren la compilación, Jest, importación XLSX y exportación con ExcelJS bajo esas versiones. No se usa la función de borrado por patrones de rimraf ni los métodos de exploración del sistema de archivos de Archiver en la aplicación.

`npm audit` es una comprobación de avisos conocidos, no una prueba de ausencia de vulnerabilidades. Antes de desplegar deben revisarse otra vez dependencias e imágenes.

## Preparación para producción

Este Compose es exclusivamente local: puertos publicados en 127.0.0.1, contraseña de DB en archivo privado local y cookies sin Secure para permitir HTTP. La imagen de API se ejecuta como usuario no root; Nginx usa una imagen no privilegiada.

Para producción: configurar NODE_ENV=production, APP_ORIGIN con HTTPS y cookies Secure, terminación TLS, secretos administrados, redes privadas y PostgreSQL sin puerto público. Revisar la configuración de proxy y limitación por IP antes de admitir tráfico de terceros; no activar trust proxy indiscriminadamente. Migrar en un paso controlado, separar usuarios de migración y aplicación con mínimo privilegio y aplicar una política de sesiones y contraseñas.

Implementar y probar copias, restauración, retención, alertas operativas, monitorización de errores y capacidad. La auditoría no tiene sellado criptográfico, el historial está limitado a 500 eventos en la interfaz y no existe integración de correo ni recuperación por email. El restablecimiento local exige acceso al host. Las evaluaciones utilizan referencias de evidencia, sin carga de documentos empresariales.

Quedan para una revisión independiente: pruebas de penetración, carga y concurrencia masiva, revisión exhaustiva de aislamiento, verificación manual con lectores de pantalla y ampliación al 200 %, y política operativa de recuperación ante desastres. No se afirma conformidad completa con WCAG, ISO ni COSO.
