# Modelo de datos

Prisma define claves, índices, relaciones y migraciones PostgreSQL. `Organization` contiene `Workspace`; cada espacio agrupa proyectos, activos, riesgos, controles, relaciones, acciones, incidencias, escenarios, decisiones, auditoría e informes. Los usuarios pertenecen a un espacio y tienen sesiones de servidor independientes.

```mermaid
erDiagram
  Organization ||--o{ Workspace : agrupa
  Workspace ||--o{ User : autoriza
  User ||--o{ Session : inicia
  Workspace ||--o{ Project : contiene
  Project ||--o{ Asset : contextualiza
  Project ||--o{ Risk : expone
  Asset ||--o{ Risk : vincula
  Asset ||--o{ Dependency : origen_destino
  Risk ||--o{ RiskAssessment : evalua
  Risk ||--o{ ControlRisk : vincula
  Control ||--o{ ControlRisk : cubre
  Control ||--o{ ControlAssessment : verifica
  Risk ||--o{ ResponseAction : trata
  Risk ||--o{ Issue : materializa
  Risk ||--o{ Decision : revisa
  Asset ||--o{ Scenario : simula
```

Los identificadores técnicos son estables; los códigos de riesgos son únicos por espacio. Los importes de acciones usan Decimal(14,2), las fechas PostgreSQL DateTime y los resultados de escenarios JSON. Las evaluaciones y decisiones son registros separados; no se sobrescribe su historial. Los controles se vinculan a varios riesgos mediante una tabla intermedia.

Las migraciones añaden restricciones para P/I/criticidad entre 1 y 5, aristas sin autorrelación y costes no negativos. No existe eliminación de riesgos en la API; el ciclo de vida permite archivar. Las relaciones entre entidades de un mismo espacio se validan en servidor. La auditoría se registra en la misma transacción de las mutaciones empresariales; no es un almacén criptográficamente inmutable.
