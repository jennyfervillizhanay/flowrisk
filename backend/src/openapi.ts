import { OpenAPIObject, SchemaObject } from "@nestjs/swagger";
const text: SchemaObject = { type: "string", minLength: 3, maxLength: 2000 };
const short: SchemaObject = { ...text, maxLength: 200 };
const string: SchemaObject = { type: "string" };
const date: SchemaObject = { type: "string", format: "date-time" };
const integer: SchemaObject = { type: "integer", minimum: 1, maximum: 5 };
const select = (values: string[]): SchemaObject => ({
  type: "string",
  enum: values,
});
const array: SchemaObject = { type: "array", items: { type: "string" } };
const risk = {
  title: short,
  cause: text,
  event: text,
  consequence: text,
  category: short,
  owner: short,
  projectId: string,
  assetId: { type: "string", nullable: true } as SchemaObject,
  reviewAt: date,
  strategy: select(["Evitar", "Mitigar", "Transferir", "Aceptar"]),
};
const contracts: Record<
  string,
  { properties: Record<string, SchemaObject>; required?: string[] }
> = {
  "POST /api/auth/login": {
    properties: {
      email: { type: "string", format: "email" },
      password: { type: "string", maxLength: 128 },
    },
  },
  "POST /api/auth/password": {
    properties: {
      current: string,
      password: { type: "string", minLength: 12, maxLength: 128 },
    },
  },
  "POST /api/risks": {
    properties: risk,
    required: [
      "title",
      "cause",
      "event",
      "consequence",
      "category",
      "owner",
      "projectId",
      "reviewAt",
    ],
  },
  "PATCH /api/risks/{id}": {
    properties: { ...risk, version: { type: "integer", minimum: 1 } },
    required: ["version"],
  },
  "POST /api/risks/{id}/assessments": {
    properties: {
      kind: select(["inherent", "residual", "target"]),
      probability: integer,
      impact: integer,
      justification: { ...text, minLength: 12 },
      evidence: text,
      controls: array,
    },
    required: ["kind", "probability", "impact", "justification", "evidence"],
  },
  "POST /api/risks/{id}/transition": {
    properties: { status: string, justification: { ...text, minLength: 12 } },
  },
  "POST /api/risks/{id}/materialize": {
    properties: {
      confirmedImpact: { ...text, minLength: 12 },
      owner: short,
      dueAt: date,
    },
  },
  "PATCH /api/profile": {
    properties: {
      name: short,
      title: { type: "string", maxLength: 100 },
      department: { type: "string", maxLength: 100 },
      avatar: { type: "string", nullable: true, maxLength: 400000 },
    },
    required: ["name", "title", "department"],
  },
  "PATCH /api/preferences": {
    properties: {
      theme: select(["dark", "light", "system"]),
      density: select(["comfortable", "compact"]),
      collapsed: { type: "boolean" },
      acknowledged: array,
      savedView: { type: "object", additionalProperties: true },
      notifications: {
        type: "object",
        additionalProperties: { type: "boolean" },
      },
    },
    required: [],
  },
  "PATCH /api/settings": {
    properties: {
      name: short,
      thresholds: {
        type: "object",
        properties: {
          low: { type: "integer", minimum: 1 },
          moderate: { type: "integer" },
          high: { type: "integer", maximum: 24 },
        },
        required: ["low", "moderate", "high"],
      },
      categories: { type: "array", items: short, minItems: 1 },
      reviewDays: { type: "integer", minimum: 1, maximum: 365 },
    },
  },
  "POST /api/users": {
    properties: {
      name: short,
      email: { type: "string", format: "email" },
      password: { type: "string", minLength: 12, maxLength: 128 },
      role: select([
        "ADMIN",
        "RISK_MANAGER",
        "PMO_MANAGER",
        "PROJECT_MANAGER",
        "CONTROL_MANAGER",
        "AUDITOR",
        "VIEWER",
      ]),
    },
  },
  "PATCH /api/users/{id}": {
    properties: {
      role: select([
        "ADMIN",
        "RISK_MANAGER",
        "PMO_MANAGER",
        "PROJECT_MANAGER",
        "CONTROL_MANAGER",
        "AUDITOR",
        "VIEWER",
      ]),
      active: { type: "boolean" },
    },
  },
  "POST /api/assets": {
    properties: {
      name: short,
      type: short,
      description: text,
      owner: short,
      criticality: integer,
      projectId: string,
    },
  },
  "PATCH /api/assets/{id}/position": {
    properties: {
      x: { type: "number", minimum: -100000, maximum: 100000 },
      y: { type: "number", minimum: -100000, maximum: 100000 },
    },
  },
  "POST /api/controls": {
    properties: {
      name: short,
      objective: text,
      type: select(["Preventivo", "Detectivo", "Correctivo"]),
      owner: short,
      procedure: text,
      frequency: short,
      reviewAt: date,
      riskIds: array,
    },
  },
  "POST /api/controls/{id}/assessments": {
    properties: {
      result: select([
        "Efectivo",
        "Parcialmente efectivo",
        "Inefectivo",
        "No evaluado",
      ]),
      design: select(["Adecuado", "Inadecuado", "No evaluado"]),
      criterion: text,
      evidence: text,
      observations: text,
    },
  },
  "POST /api/actions": {
    properties: {
      riskId: string,
      title: short,
      owner: short,
      strategy: select(["Evitar", "Mitigar", "Transferir", "Aceptar"]),
      expectedResult: text,
      dueAt: date,
      cost: { type: "number", minimum: 0, maximum: 1e10 },
    },
    required: [
      "riskId",
      "title",
      "owner",
      "strategy",
      "expectedResult",
      "dueAt",
    ],
  },
  "PATCH /api/actions/{id}": {
    properties: {
      status: select(["Pendiente", "En curso", "Completada"]),
      evidence: text,
    },
  },
  "POST /api/actions/{id}/approve": {
    properties: { justification: { ...text, minLength: 12 } },
  },
  "PATCH /api/issues/{id}": {
    properties: {
      status: select(["Abierta", "En resolución", "Cerrada"]),
      resolution: { ...text, minLength: 12 },
    },
  },
  "POST /api/decisions": {
    properties: {
      riskId: string,
      type: select([
        "Revisión periódica",
        "Revisión de cierre",
        "Escalado",
        "Tratamiento",
      ]),
      justification: { ...text, minLength: 12 },
      participants: short,
      nextReview: date,
    },
  },
  "POST /api/dependencies": {
    properties: {
      sourceId: string,
      targetId: string,
      type: select([
        "Técnica",
        "Operativa",
        "Temporal",
        "Contractual",
        "Financiera",
        "De recursos",
      ]),
      description: { ...text, minLength: 12 },
      criticality: integer,
      owner: short,
    },
  },
  "PATCH /api/dependencies/{id}": {
    properties: {
      description: { ...text, minLength: 12 },
      criticality: integer,
      status: select(["Activa", "Inactiva"]),
    },
  },
  "POST /api/scenarios": {
    properties: {
      name: short,
      hypothesis: { ...text, minLength: 12 },
      assetId: string,
      probability: integer,
      impact: integer,
    },
  },
  "POST /api/imports/preview": {
    properties: {
      format: select(["csv", "xlsx"]),
      content: { type: "string", format: "byte", maxLength: 400000 },
    },
  },
  "POST /api/imports/confirm": {
    properties: {
      projectId: string,
      reviewAt: date,
      rows: {
        type: "array",
        minItems: 1,
        maxItems: 100,
        items: {
          type: "object",
          properties: {
            title: short,
            cause: text,
            event: text,
            consequence: text,
            category: short,
            owner: short,
          },
          required: [
            "title",
            "cause",
            "event",
            "consequence",
            "category",
            "owner",
          ],
        },
      },
    },
  },
};
export function enrichOpenApi(document: OpenAPIObject) {
  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of ["get", "post", "patch"] as const) {
      const operation = item?.[method];
      if (!operation) continue;
      operation.tags = [path.split("/")[2] ?? "system"];
      if (!["/api/auth/login", "/api/health"].includes(path))
        operation.security = [{ cookie: [] }];
      operation.responses = {
        ...operation.responses,
        "400": { description: "Validación o regla de negocio no satisfecha" },
        "401": { description: "Sesión ausente, inválida o caducada" },
        "403": { description: "Permiso o token CSRF insuficiente" },
        "404": {
          description: "Registro no disponible en el espacio autorizado",
        },
        "409": { description: "Duplicado o edición concurrente" },
        "429": { description: "Límite de solicitudes alcanzado" },
      };
      const contract = contracts[`${method.toUpperCase()} ${path}`];
      if (contract)
        operation.requestBody = {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: contract.properties,
                required: contract.required ?? Object.keys(contract.properties),
              },
            },
          },
        };
      if (method !== "get" && path !== "/api/auth/login")
        operation.parameters = [
          ...(operation.parameters ?? []),
          {
            name: "X-CSRF-Token",
            in: "header",
            required: true,
            description: "Valor csrf devuelto por login o auth/me",
            schema: { type: "string" },
          },
        ];
      if (path === "/api/reports/export")
        operation.parameters = [
          "format",
          "project",
          "category",
          "status",
          "severity",
        ].map((name) => ({
          name,
          in: "query",
          required: name === "format",
          schema: name === "format" ? select(["pdf", "xlsx", "csv"]) : string,
        }));
    }
  }
}
