import { test, expect, request, APIRequestContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as argon2 from "argon2";
let admin: APIRequestContext,
  viewer: APIRequestContext,
  foreign: APIRequestContext;
let csrf: string;
let riskId: string;
let actionId: string;
const password = "Only-for-isolated-tests-2026";
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const base = process.env.TEST_API_URL ?? "http://127.0.0.1:8103";
const risk = {
  title: "Prueba de continuidad integrada",
  cause: "Falta de alternativa al proveedor principal",
  event: "Interrupción temporal del servicio contratado",
  consequence: "Retraso en la entrega de las operaciones",
  category: "Continuidad operativa",
  owner: "Equipo de pruebas",
  projectId: "pr-0",
  assetId: "as-0",
  reviewAt: "2026-12-20T12:00:00Z",
  strategy: "Mitigar",
};
async function login(email: string, password: string) {
  const context = await request.newContext({ baseURL: base });
  const r = await context.post("/api/auth/login", {
    data: { email, password },
  });
  expect(r.ok()).toBeTruthy();
  const data = await r.json();
  const storageState = await context.storageState();
  await context.dispose();
  const authed = await request.newContext({
    baseURL: base,
    storageState,
    extraHTTPHeaders: { "X-CSRF-Token": data.csrf },
  });
  return { context: authed, csrf: data.csrf };
}
test.beforeAll(async () => {
  if (
    !new URL(process.env.DATABASE_URL!).pathname.startsWith("/flowrisk_test_")
  )
    throw new Error("Las pruebas requieren una base aislada");
  const creds = JSON.parse(readFileSync(".local/access.json", "utf8"));
  const session = await login(creds.email, creds.password);
  admin = session.context;
  csrf = session.csrf;
  const hash = await argon2.hash(password);
  await db.user.update({
    where: { id: "viewer-demo" },
    data: { passwordHash: hash },
  });
  viewer = (await login("consulta@flowrisk.local", password)).context;
  await db.organization.create({
    data: {
      id: "org-isolation",
      name: "Aislamiento",
      workspaces: {
        create: {
          id: "ws-isolation",
          name: "Espacio aislado",
          config: {
            thresholds: { low: 4, moderate: 9, high: 15 },
            categories: ["Tecnología"],
            reviewDays: 30,
          },
          users: {
            create: {
              email: "other@flowrisk.local",
              name: "Otro espacio",
              role: "ADMIN",
              passwordHash: hash,
            },
          },
        },
      },
    },
  });
  foreign = (await login("other@flowrisk.local", password)).context;
});
test.afterAll(async () => {
  await Promise.all([
    admin?.dispose(),
    viewer?.dispose(),
    foreign?.dispose(),
    db.$disconnect(),
  ]);
});
test("la API exige autenticación", async () => {
  const r = await request.newContext({ baseURL: base });
  expect((await r.get("/api/state")).status()).toBe(401);
  await r.dispose();
});
test("rechaza credenciales inválidas sin revelar cuentas", async () => {
  const r = await request.newContext({ baseURL: base });
  expect(
    (
      await r.post("/api/auth/login", {
        data: { email: "unknown@flowrisk.local", password: "incorrecta" },
      })
    ).status(),
  ).toBe(401);
  await r.dispose();
});
test("sesión HttpOnly y usuario sin hash", async () => {
  const me = await (await admin.get("/api/auth/me")).json();
  expect(me.user.passwordHash).toBeUndefined();
  const state = await admin.storageState();
  expect(state.cookies.find((c) => c.name === "fr_session")).toMatchObject({
    httpOnly: true,
    sameSite: "Strict",
  });
});
test("bloquea mutaciones sin CSRF y desde otro origen", async () => {
  expect(
    (
      await admin.patch("/api/preferences", {
        headers: { "X-CSRF-Token": "" },
        data: { theme: "dark" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await admin.patch("/api/preferences", {
        headers: { Origin: "https://untrusted.example" },
        data: { theme: "dark" },
      })
    ).status(),
  ).toBe(403);
});
test("consulta no puede crear ni evaluar", async () => {
  expect((await viewer.post("/api/risks", { data: risk })).status()).toBe(403);
  expect(
    (
      await viewer.post("/api/risks/risk-12/assessments", { data: {} })
    ).status(),
  ).toBe(403);
  expect((await viewer.get("/api/audit")).status()).toBe(403);
});
test("aísla lectura, detalle, grafo y mutaciones entre espacios", async () => {
  const state = await (await foreign.get("/api/state")).json();
  expect(state.risks).toHaveLength(0);
  expect(state.assets).toHaveLength(0);
  expect((await foreign.get("/api/risks/risk-12")).status()).toBe(404);
  expect((await foreign.get("/api/dependencies/as-0/analysis")).status()).toBe(
    404,
  );
  expect(
    (
      await foreign.patch("/api/risks/risk-12", {
        data: { version: 1, title: "Intento cruzado" },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await foreign.post("/api/actions", {
        data: {
          riskId: "risk-12",
          title: "Intento de acción",
          owner: "Otro espacio",
          strategy: "Mitigar",
          expectedResult: "Sin acceso al riesgo de otro espacio",
          dueAt: risk.reviewAt,
        },
      })
    ).status(),
  ).toBe(404);
});
test("crea un riesgo persistente y auditado", async () => {
  const r = await admin.post("/api/risks", { data: risk });
  expect(r.ok()).toBeTruthy();
  const data = await r.json();
  riskId = data.id;
  expect((await (await admin.get(`/api/risks/${riskId}`)).json()).title).toBe(
    risk.title,
  );
  const audit = await (await admin.get("/api/audit")).json();
  expect(audit.some((a: { entityId: string }) => a.entityId === riskId)).toBe(
    true,
  );
});
test("detecta edición concurrente con versión", async () => {
  expect(
    (
      await admin.patch(`/api/risks/${riskId}`, {
        data: { version: 1, title: risk.title + " actualizada" },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await admin.patch(`/api/risks/${riskId}`, {
        data: { version: 1, title: "Edición obsoleta" },
      })
    ).status(),
  ).toBe(409);
});
test("valida escala, evidencia y conserva evaluaciones", async () => {
  const data = {
    kind: "residual",
    probability: 4,
    impact: 5,
    justification: "El proveedor carece de alternativa validada en producción.",
    evidence: "Prueba aislada del procedimiento de continuidad",
    controls: [],
  };
  expect(
    (
      await admin.post(`/api/risks/${riskId}/assessments`, {
        data: { ...data, probability: 6 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (await admin.post(`/api/risks/${riskId}/assessments`, { data })).ok(),
  ).toBeTruthy();
  expect(
    (
      await admin.post(`/api/risks/${riskId}/assessments`, {
        data: { ...data, probability: 3 },
      })
    ).ok(),
  ).toBeTruthy();
  const r = await (await admin.get(`/api/risks/${riskId}`)).json();
  expect(r.assessments).toHaveLength(2);
  expect(r.assessments[0].probability).toBe(3);
});
test("impide transiciones inválidas", async () => {
  expect(
    (
      await admin.post(`/api/risks/${riskId}/transition`, {
        data: {
          status: "Cerrado",
          justification: "No se han verificado las acciones.",
        },
      })
    ).status(),
  ).toBe(400);
  for (const status of ["En evaluación", "Evaluado", "En tratamiento"])
    expect(
      (
        await admin.post(`/api/risks/${riskId}/transition`, {
          data: {
            status,
            justification:
              "Evaluación y tratamiento autorizados en prueba aislada.",
          },
        })
      ).ok(),
    ).toBeTruthy();
});
test("control evalúa eficacia sin reducir automáticamente el residual", async () => {
  const before = await (await admin.get("/api/risks/risk-12")).json();
  expect(
    (
      await admin.post("/api/controls/ct-12/assessments", {
        data: {
          result: "Inefectivo",
          design: "Inadecuado",
          criterion: "Muestra de diez ejecuciones revisadas",
          evidence: "Registro aislado de evaluación de control",
          observations: "Requiere corrección y evaluación posterior.",
        },
      })
    ).ok(),
  ).toBeTruthy();
  const after = await (await admin.get("/api/risks/risk-12")).json();
  expect(after.assessments).toEqual(before.assessments);
});
test("la propagación tiene distancias conocidas y no afecta al origen", async () => {
  const result = await (
    await admin.get("/api/dependencies/as-28/analysis")
  ).json();
  expect(
    result.affected.map((r: { id: string; distance: number }) => [
      r.id,
      r.distance,
    ]),
  ).toEqual([
    ["as-29", 1],
    ["as-30", 2],
  ]);
  expect(result.affected.some((r: { id: string }) => r.id === "as-28")).toBe(
    false,
  );
});
test("rechaza autociclos y ciclos temporales", async () => {
  const data = {
    sourceId: "as-32",
    targetId: "as-33",
    type: "Temporal",
    description: "Planificación de prueba con precedencia explícita.",
    criticality: 3,
    owner: "Equipo de pruebas",
  };
  expect(
    (
      await admin.post("/api/dependencies", {
        data: { ...data, targetId: "as-32" },
      })
    ).status(),
  ).toBe(400);
  expect((await admin.post("/api/dependencies", { data })).ok()).toBeTruthy();
  expect(
    (
      await admin.post("/api/dependencies", {
        data: { ...data, sourceId: "as-33", targetId: "as-32" },
      })
    ).status(),
  ).toBe(400);
});
test("el escenario guarda una comparación sin alterar riesgos", async () => {
  const before = await (await admin.get("/api/risks/risk-28")).json();
  const response = await admin.post("/api/scenarios", {
    data: {
      name: "Indisponibilidad de prueba",
      hypothesis:
        "El proveedor queda indisponible durante una ventana operativa.",
      assetId: "as-28",
      probability: 5,
      impact: 5,
    },
  });
  expect(response.ok()).toBeTruthy();
  const scenario = await response.json();
  expect(scenario.result.affected).toHaveLength(2);
  expect(
    scenario.result.risks.every(
      (r: { alternative: number }) => r.alternative === 25,
    ),
  ).toBe(true);
  expect(
    (await (await admin.get("/api/risks/risk-28")).json()).assessments,
  ).toEqual(before.assessments);
});
test("acciones requieren aprobación y evidencia para completarse", async () => {
  const r = await admin.post("/api/actions", {
    data: {
      riskId,
      title: "Validar una alternativa de servicio",
      owner: "Equipo de pruebas",
      strategy: "Mitigar",
      expectedResult: "Alternativa validada con evidencia reproducible.",
      dueAt: risk.reviewAt,
      cost: 1200,
    },
  });
  expect(r.ok()).toBeTruthy();
  actionId = (await r.json()).id;
  expect(
    (
      await admin.patch(`/api/actions/${actionId}`, {
        data: { status: "Completada", evidence: "Prueba completada" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await admin.post(`/api/actions/${actionId}/approve`, {
        data: {
          justification:
            "El plan responde al escenario identificado y tiene responsable.",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await admin.patch(`/api/actions/${actionId}`, {
        data: {
          status: "Completada",
          evidence: "Prueba final reproducible y revisada.",
        },
      })
    ).ok(),
  ).toBeTruthy();
});
test("materializar conserva el riesgo y crea incidencia vinculada", async () => {
  const r = await admin.post(`/api/risks/${riskId}/materialize`, {
    data: {
      owner: "Equipo de pruebas",
      dueAt: risk.reviewAt,
      confirmedImpact: "Indisponibilidad confirmada durante 30 minutos.",
    },
  });
  expect(r.ok()).toBeTruthy();
  expect((await r.json()).riskId).toBe(riskId);
  const after = await (await admin.get(`/api/risks/${riskId}`)).json();
  expect(after.status).toBe("Materializado");
  expect(after.assessments).toHaveLength(2);
});
test("exportaciones auténticas y filtros aislados", async () => {
  for (const format of ["pdf", "xlsx", "csv"]) {
    const r = await admin.get(
      `/api/reports/export?format=${format}&project=pr-0`,
    );
    expect(r.ok()).toBeTruthy();
    const data = await r.body();
    if (format === "pdf") {
      expect(data.subarray(0, 4).toString()).toBe("%PDF");
      expect(data.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(2);
    }
    if (format === "xlsx") expect(data.subarray(0, 2).toString()).toBe("PK");
    if (format === "csv") expect(data.toString()).toContain("Código");
  }
  expect((await viewer.get("/api/reports/export?format=csv")).status()).toBe(
    403,
  );
  const other = await foreign.get("/api/reports/export?format=csv");
  expect(await other.text()).not.toContain("FR-001");
});
test("importa CSV con mapeo validado y omite duplicados", async () => {
  const content = Buffer.from(
    'Título;Causa\n"Riesgo; prueba";Causa identificada',
  ).toString("base64");
  const p = await admin.post("/api/imports/preview", {
    data: { format: "csv", content },
  });
  expect((await p.json()).rows[0][0]).toBe("Riesgo; prueba");
  const row = {
    title: "Importación de prueba única",
    cause: risk.cause,
    event: risk.event,
    consequence: risk.consequence,
    category: risk.category,
    owner: risk.owner,
  };
  const data = { projectId: "pr-0", reviewAt: risk.reviewAt, rows: [row, row] };
  expect(
    await (await admin.post("/api/imports/confirm", { data })).json(),
  ).toMatchObject({ created: 1, duplicates: 1 });
  expect(
    await (await admin.post("/api/imports/confirm", { data })).json(),
  ).toMatchObject({ created: 0, duplicates: 2 });
});
test("perfil y preferencias persisten, imagen arbitraria y umbrales inválidos se rechazan", async () => {
  expect(
    (
      await admin.patch("/api/profile", {
        data: {
          name: "Administración",
          title: "Responsable del espacio",
          department: "Gobernanza y riesgos",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await admin.patch("/api/profile", {
        data: {
          name: "Administración",
          title: "Prueba",
          department: "Prueba",
          avatar: "data:image/svg+xml;base64,PHN2Zz4=",
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (await admin.patch("/api/preferences", { data: { theme: "light" } })).ok(),
  ).toBeTruthy();
  expect(
    (await (await admin.get("/api/auth/me")).json()).user.preferences.theme,
  ).toBe("light");
  await admin.patch("/api/preferences", { data: { theme: "dark" } });
  expect(
    (
      await admin.patch("/api/settings", {
        data: {
          name: "Operaciones",
          thresholds: { low: 9, moderate: 4, high: 15 },
          categories: ["Tecnología"],
          reviewDays: 30,
        },
      })
    ).status(),
  ).toBe(400);
});
test("no permite autoelevar permisos ni exponer usuarios ajenos", async () => {
  const me = await (await admin.get("/api/auth/me")).json();
  expect(
    (
      await admin.patch(`/api/users/${me.user.id}`, {
        data: { role: "VIEWER", active: true },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await foreign.patch("/api/users/viewer-demo", {
        data: { role: "ADMIN", active: true },
      })
    ).status(),
  ).toBe(404);
  expect(csrf).toBeTruthy();
});
test("XLSX se previsualiza con valores numéricos y cabecera", async () => {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Datos");
  sheet.addRow(["Título", "Causa"]);
  sheet.addRow(["Prueba importada desde Excel", "Causa del registro"]);
  const content = Buffer.from(await book.xlsx.writeBuffer()).toString("base64");
  const response = await admin.post("/api/imports/preview", {
    data: { format: "xlsx", content },
  });
  expect(response.ok()).toBeTruthy();
  expect((await response.json()).rows[0][0]).toBe(
    "Prueba importada desde Excel",
  );
});
test("la fotografía se decodifica, se reescribe y persiste sin aceptar imágenes corruptas", async () => {
  const { default: sharp } = await import("sharp");
  const png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#9b94b2" },
  })
    .png()
    .toBuffer();
  const profile = {
    name: "Administración",
    title: "Responsable del espacio",
    department: "Gobernanza y riesgos",
  };
  const response = await admin.patch("/api/profile", {
    data: {
      ...profile,
      avatar: "data:image/png;base64," + png.toString("base64"),
    },
  });
  expect(response.ok()).toBeTruthy();
  expect((await response.json()).avatar).toMatch(/^data:image\/webp;base64,/);
  const corrupt = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
  expect(
    (
      await admin.patch("/api/profile", {
        data: {
          ...profile,
          avatar: "data:image/png;base64," + corrupt.toString("base64"),
        },
      })
    ).status(),
  ).toBe(400);
  await admin.patch("/api/profile", { data: { ...profile, avatar: null } });
});
test("las alertas se derivan en servidor y las preferencias filtran condiciones", async () => {
  const before = await (await admin.get("/api/state")).json();
  expect(
    before.alerts.some((a: { type: string }) => a.type === "critical"),
  ).toBeTruthy();
  await admin.patch("/api/preferences", {
    data: { notifications: { critical: false } },
  });
  const after = await (await admin.get("/api/state")).json();
  expect(
    after.alerts.some((a: { type: string }) => a.type === "critical"),
  ).toBe(false);
  await admin.patch("/api/preferences", {
    data: {
      notifications: {
        critical: true,
        increase: true,
        review: true,
        overdue: true,
        control: true,
        issue: true,
      },
    },
  });
});
test("no clasifica como bajos los riesgos que aún no tienen evaluación", async () => {
  const r = await admin.post("/api/risks", {
    data: {
      ...risk,
      title: "Riesgo sin evaluación para verificar exportación",
    },
  });
  expect(r.ok()).toBeTruthy();
  const code = (await r.json()).code;
  const csv = await (
    await admin.get("/api/reports/export?format=csv&severity=Bajo")
  ).text();
  expect(csv).not.toContain(code);
});
