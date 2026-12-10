<p align="left"><img src="frontend/public/brand/horizontal.svg" width="230" alt="FlowRisk"></p>

# FlowRisk

**Gestión preventiva de riesgos y dependencias para PMO IT.**

[![Verificación FlowRisk](https://github.com/jennyfervillizhanay/flowrisk/actions/workflows/ci.yml/badge.svg)](https://github.com/jennyfervillizhanay/flowrisk/actions/workflows/ci.yml)

`TypeScript` · `React` · `NestJS` · `PostgreSQL` · `Prisma` · `Docker`

FlowRisk conecta riesgos, controles y dependencias tecnológicas para identificar prioridades, justificar evaluaciones y estudiar posibles impactos en cadena. Aplicación local independiente, con datos sintéticos, persistencia PostgreSQL y sesiones de servidor. Repositorio público con ejecución local y datos de demostración. Sin licencia asignada.

![Vista general en tema oscuro](docs/captures/vista-general-oscura.png)


## Demostración visual

| Indicador | Cobertura |
|---|---:|
| Módulos funcionales | 18 |
| Proyectos de demostración | 12 |
| Riesgos registrados | 60 |
| Evaluaciones de riesgo | 480 |
| Pruebas automatizadas superadas | 109 |
| Capturas de la aplicación | 41 |

### Interfaz en tema claro

![Vista general](docs/captures/vista-general-clara.png)

### Registro y evaluación de riesgos

| Registro | Matriz de exposición |
|---|---|
| ![Registro](docs/captures/registro-riesgos.png) | ![Matriz](docs/captures/matriz.png) |

### Análisis de dependencias y escenarios

| Dependencias | Escenarios |
|---|---|
| ![Dependencias](docs/captures/dependencias.png) | ![Escenarios](docs/captures/escenarios.png) |

### Seguimiento y reporting

| Planes de respuesta | Informes |
|---|---|
| ![Planes](docs/captures/planes-respuesta-claro.png) | ![Informes](docs/captures/informes-claro.png) |

[Consultar la galería completa de 41 capturas](docs/captures)

## Informes de demostración

| Recurso | Formato |
|---|---|
| [Informe de riesgos y exposición](examples/FlowRisk-riesgos.pdf) | PDF |
| [Registro e indicadores](examples/FlowRisk-riesgos.xlsx) | Excel |
| [Plantilla de importación](examples/importacion-riesgos.csv) | CSV |

## Ejecutar en local

Requisitos: Node.js 24.15 o posterior de la rama 24, npm, Python 3 y Docker Compose. Puertos: 5193 (interfaz), 8093 (API), 5453 (PostgreSQL). Los servicios usan el proyecto Compose `flowrisk` y un volumen propio.

```sh
python3 scripts/init.py
npm ci
npm run db:generate
docker compose up -d --wait db
npm run db:migrate
npm run build
npm run db:seed
npm run dev
```

Interfaz: **http://localhost:5193**. Documentación API: **http://localhost:8093/api/docs**.

El instalador genera una contraseña aleatoria. Abre `.local/access.json` con tu editor para consultar el correo y la contraseña de instalación. El archivo tiene permisos 600 y está excluido de Git. No copies credenciales a incidencias o capturas. La cuenta inicial se denomina «Administración»; puedes cambiar su nombre visible en Mi perfil. Los otros dos usuarios sintéticos no tienen una contraseña de acceso conocida; administración puede crear cuentas para probar cada rol.

La semilla se ejecuta **una sola vez** si no existen espacios de trabajo. No reinicializa datos en cada arranque. Para recuperar el acceso a la cuenta inicial:

```sh
node --env-file=.env scripts/reset-password.cjs
```

El comando confirma la operación, genera otra contraseña en el archivo privado e invalida las sesiones de la cuenta.

Para ejecutar toda la aplicación en contenedores, después de la instalación y la semilla:

```sh
docker compose up -d --build
```

Para detener los servicios sin borrar datos: `docker compose stop`. Para trabajar sin Docker en la aplicación, mantén únicamente PostgreSQL en Compose y usa `npm run dev`. También puedes configurar un PostgreSQL 17 independiente mediante `DATABASE_URL`.

## Funcionalidad disponible

- Inicio y cierre de sesión; contraseña Argon2id, cookies HttpOnly, expiración e invalidación de sesiones, protección CSRF, límites de solicitudes y siete roles.
- Registro, modificación con control de versión, evaluaciones e historial por riesgo. Transiciones validadas, aceptación autorizada y materialización como incidencia vinculada.
- Matriz 5 × 5 con recuentos reales, riesgo inherente/residual/objetivo, filtro por celda y alternativa tabular.
- Catálogo de controles, evaluaciones de diseño y eficacia con evidencia. Eficacia y cobertura con denominadores distintos.
- Activos y servicios vinculados a proyectos; relaciones dirigidas persistidas, inspector, zoom, minimapa y guardado de posiciones en React Flow.
- Propagación mediante BFS, distancias, caminos mínimos y detección de ciclos mediante DFS. Rechazo de ciclos temporales al crear relaciones.
- Escenarios deterministas guardados con resultados base y alternativos. No modifican el registro ni calculan probabilidades reales a partir de niveles ordinales.
- Acciones con responsable, costes en EUR, vencimientos, aprobación y evidencia. Incidencias y revisiones con decisiones trazables.
- Alertas calculadas en servidor, reconocimiento persistente y preferencias personales por tipo de condición.
- Importación CSV/XLSX: lectura, mapeo, previsualización, validación y duplicados por título/proyecto. Hasta 100 registros y 300 KB por archivo.
- Informe de registro y exposición: previsualización, filtros de proyecto/severidad, historial, PDF paginado, XLSX con siete hojas y CSV UTF-8 protegido frente a fórmulas.
- Perfil persistente con foto PNG/JPEG/WebP, preferencias de tema/densidad/navegación, metodología y categorías configurables.
- Tablas con ordenación, paginación, búsqueda, columnas y presentación guardada por usuario.

## Arquitectura

Monorepositorio npm con frontend y backend independientes. React 19, TypeScript, Vite 7, Tailwind 4 y tokens propios; React Router, TanStack Query/Table, React Flow y Recharts. NestJS 11, Prisma 7 con adaptador PostgreSQL, PostgreSQL 17, Zod, PDFKit y ExcelJS. Jest, Vitest y Playwright para verificación. Geist se sirve desde archivos locales.

```mermaid
flowchart LR
  UI[React y TanStack Query] -->|Cookie HttpOnly y CSRF| API[NestJS: módulos de dominio]
  API --> AUTH[Sesiones y permisos]
  API --> RISK[Evaluaciones y ciclo de vida]
  API --> GRAPH[BFS, DFS y escenarios]
  API --> REPORT[Informes e importación]
  API --> ORM[Prisma y transacciones auditadas]
  ORM --> DB[(PostgreSQL 17)]
```

Los módulos de NestJS separan autenticación, riesgos, espacio de trabajo, análisis y reporting. Las operaciones sensibles verifican el espacio autorizado en el servidor. El usuario pertenece a un espacio; esta versión no ofrece cambio entre varias organizaciones dentro de una misma cuenta. Las pruebas utilizan un segundo espacio para comprobar acceso cruzado a registros, relaciones y exportaciones.

## Metodología y datos

Exposición = probabilidad × impacto, con niveles enteros de 1 a 5. Umbrales iniciales: Bajo 1–4, Moderado 5–9, Alto 10–15, Crítico 16–25. Es una escala ordinal de priorización; no expresa probabilidades calibradas ni pérdidas económicas. Las evaluaciones residual y objetivo requieren una justificación propia. Un control efectivo no reduce automáticamente el riesgo.

La instalación crea 12 proyectos, 60 riesgos, 36 activos, 30 relaciones, 25 controles, 40 acciones, 12 incidencias, 480 evaluaciones de riesgo, 21 evaluaciones de control y 6 revisiones. Todo es sintético. Las sesiones, auditoría, escenarios e informes crecen al utilizar la aplicación. La vista general distingue los riesgos activos de los materializados, cerrados y archivados.

El histórico muestra cuántos riesgos tienen una evaluación residual alta/crítica al cierre de cada mes; incluye todos los estados del registro. No reconstruye estados de gestión pasados ni inventa comparaciones de periodos. Consulta [metodología e indicadores](docs/risk-methodology.md) y [análisis de dependencias](docs/dependency-analysis.md).

## Verificación

```sh
npm run db:generate
npm run verify
npm run typecheck
npm audit
```

`verify` compila, ejecuta lint y pruebas unitarias, crea una base PostgreSQL temporal `flowrisk_test_<timestamp>`, aplica las migraciones, carga su semilla y ejecuta integración y E2E en los puertos 8103/5203. Finalmente elimina exclusivamente esa base temporal. No usa ni borra registros de la demostración. Necesita Docker con el servicio `db` arrancado y Chromium de Playwright instalado: `npx playwright install chromium`.

La integración continua mediante GitHub Actions verifica la compilación, las pruebas automatizadas, TypeScript y la auditoría de dependencias.

Capturas reales en [docs/captures](docs/captures). Los ejemplos en [examples](examples) se generan desde la API mediante `node scripts/capture.cjs`. La revisión visual y las comprobaciones automatizadas no equivalen a una certificación completa de accesibilidad o seguridad.

## Seguridad y alcance de producción

Consulta [permisos y aislamiento](docs/permissions.md), [modelo de datos](docs/data-model.md) y [seguridad y despliegue](docs/security.md).

Esta versión permite revisar un producto local funcional. Antes de operar comercialmente se necesitan HTTPS, secretos administrados, copias de seguridad y restauración probada, monitorización, pruebas de carga, revisión independiente de seguridad y accesibilidad y una política de retención. No hay envío de correo, SSO, conectores externos, telemetría ni modelo predictivo de IA. La evidencia es una referencia textual; no hay repositorio de documentos adjuntos. La API ofrece un único informe de registro/exposición con sus anexos, no todas las plantillas especializadas descritas en el alcance futuro. No se incluyen tablas dinámicas nativas, calibración probabilística ni análisis de pérdidas monetarias.

Las preferencias regionales se fijan en es-ES, EUR y Europe/Madrid. La administración puede modificar categorías, límites de severidad y frecuencia orientativa de revisión; no se ha incorporado un diseñador general de políticas o escalados. Los cambios de fecha no se recalculan retroactivamente sobre los riesgos existentes.

## Estado de la revisión local

La batería local incluye 73 pruebas de backend, 3 de frontend, 24 de API/integración y 9 E2E. Revisa las salidas actuales al repetirla. Comprueba las 25 combinaciones de exposición, cero denominadores, ciclos, propagación, permisos, aislamiento, edición concurrente, importaciones, exportaciones, avatares, persistencia de ajustes y columnas. El recorrido visual automatizado cubre 18 rutas en ambos temas; la comprobación responsive cubre seis anchuras en cinco rutas representativas. La inspección manual de ampliación al 200 % y lectores de pantalla sigue pendiente.
