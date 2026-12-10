# Permisos y aislamiento

Todos los roles pueden consultar registros de su espacio y cambiar su perfil y preferencias. Las rutas mutables requieren sesión y token CSRF. El servidor obtiene el espacio del usuario autenticado; no acepta un workspaceId proporcionado por el cliente.

| Rol | Capacidades adicionales |
| --- | --- |
| Administrador | Todas las capacidades; usuarios y configuración |
| Responsable de riesgos | Riesgos, evaluación, aprobaciones, controles, dependencias, acciones, incidencias, escenarios, informes y auditoría |
| Responsable de PMO | Riesgos, evaluación, aprobaciones, acciones, incidencias, escenarios, informes y auditoría |
| Responsable de proyecto | Riesgos, evaluación, acciones, incidencias, escenarios e informes |
| Responsable de controles | Controles, acciones e informes |
| Auditor | Informes y auditoría |
| Consulta | Solo consulta |

`backend/src/domain.ts` contiene la matriz efectiva. Ningún administrador puede cambiar sus propios permisos mediante la API. Cambiar rol o desactivar una cuenta invalida sus sesiones. Un usuario pertenece a un único espacio en esta versión; los roles son fijos y no existe un editor de permisos personalizados.

Las comprobaciones de aislamiento verifican lectura general, detalle por identificador, edición de riesgos, relaciones, acciones, usuarios y exportaciones entre dos espacios. La separación se aplica en las consultas de la aplicación; no hay políticas RLS de PostgreSQL. No se presenta la solución como un sistema multiempresa certificado.
