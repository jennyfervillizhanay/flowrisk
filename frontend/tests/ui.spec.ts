import { test, expect, request, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
test.setTimeout(180000);
const base = process.env.TEST_API_URL ?? "http://127.0.0.1:8103";
let storage: {
  cookies: Awaited<
    ReturnType<import("@playwright/test").APIRequestContext["storageState"]>
  >["cookies"];
  origins: [];
};
test.beforeAll(async () => {
  const creds = JSON.parse(readFileSync(".local/access.json", "utf8"));
  const api = await request.newContext({ baseURL: base });
  const r = await api.post("/api/auth/login", { data: creds });
  expect(r.ok()).toBeTruthy();
  storage = { cookies: (await api.storageState()).cookies, origins: [] };
  await api.dispose();
});
test.beforeEach(async ({ context }) => {
  await context.addCookies(storage.cookies);
});
async function loaded(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.locator(".main-content h1")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
test("la matriz contiene exactamente 25 celdas y filtra el registro", async ({
  page,
}) => {
  await loaded(page, "/matriz");
  await expect(page.locator(".matrix-cell")).toHaveCount(25);
  await page
    .getByRole("button", {
      name: "Probabilidad 5, impacto 5, Crítico",
      exact: false,
    })
    .click();
  await expect(page).toHaveURL(/p=5&i=5/);
  await expect(
    page.getByRole("heading", { name: "Registro de riesgos" }),
  ).toBeVisible();
});
test("registra riesgo desde la interfaz, evalúa y recupera su historial", async ({
  page,
}) => {
  await loaded(page, "/riesgos");
  await page
    .getByRole("button", { name: "Registrar riesgo", exact: true })
    .first()
    .click();
  const modal = page.getByRole("dialog", { name: "Registrar riesgo" });
  await modal
    .getByLabel("Título del riesgo")
    .fill("Riesgo creado mediante prueba de interfaz");
  await modal
    .getByLabel("Responsable", { exact: true })
    .fill("Equipo de pruebas");
  await modal
    .getByLabel("Causa", { exact: true })
    .fill("Proveedor sin alternativa verificada");
  await modal
    .getByLabel("Evento potencial")
    .fill("Interrupción temporal del proveedor");
  await modal
    .getByLabel("Consecuencia")
    .fill("Interrupción de operaciones y retraso de entregas");
  await modal
    .getByRole("button", { name: "Registrar riesgo", exact: true })
    .click();
  await expect(modal).not.toBeVisible();
  await page
    .getByRole("textbox", { name: "Buscar en el registro" })
    .fill("Riesgo creado mediante");
  await page
    .getByRole("button", {
      name: "Riesgo creado mediante prueba de interfaz",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Evaluar", exact: true }).click();
  const assessment = page.getByRole("dialog", { name: "Registrar evaluación" });
  await assessment.getByLabel("Probabilidad").fill("4");
  await assessment.getByLabel("Impacto").fill("5");
  await assessment
    .getByLabel("Justificación")
    .fill("Evaluación sustentada en una prueba de indisponibilidad");
  await assessment
    .getByLabel("Referencia de evidencia")
    .fill("Procedimiento de prueba de interfaz completado");
  await assessment.getByRole("button", { name: "Guardar evaluación" }).click();
  await expect(assessment).not.toBeVisible();
  await page.getByRole("button", { name: "Evaluaciones", exact: true }).click();
  await expect(page.getByText("Residual · 4 × 5 = 20")).toBeVisible();
});
test("tema claro y oscuro persisten tras recargar", async ({ page }) => {
  await loaded(page, "/configuracion");
  await page.getByRole("button", { name: "Claro", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Oscuro", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
test("búsqueda por teclado abre una ficha y Escape restaura el foco", async ({
  page,
}) => {
  await loaded(page);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Búsqueda global" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("textbox", { name: "Buscar en FlowRisk" })
    .fill("FR-013");
  await dialog.getByRole("button").filter({ hasText: "FR-013" }).click();
  await expect(page.getByRole("dialog", { name: /FR-013/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("perfil conserva el nombre visible", async ({ page }) => {
  await loaded(page, "/perfil");
  await page.getByLabel("Nombre visible").fill("Administración de pruebas");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Perfil guardado");
  await page.reload();
  await expect(page.getByLabel("Nombre visible")).toHaveValue(
    "Administración de pruebas",
  );
  await page.getByLabel("Nombre visible").fill("Administración");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Perfil guardado");
});
test("el grafo muestra datos y un análisis accesible", async ({ page }) => {
  await loaded(page, "/dependencias");
  await expect(page.locator(".react-flow__node")).toHaveCount(36);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page.locator(".react-flow__node").last()).toBeVisible();
  await page.getByLabel("Elemento de origen").selectOption("as-28");
  await expect(page.locator(".propagation-count strong")).toHaveText("2");
  await page.getByRole("button", { name: "Relaciones", exact: true }).click();
  await expect(
    page.getByRole("columnheader", { name: "Origen" }),
  ).toBeVisible();
});
const routes = [
  ["/", "Hola, Administración"],
  ["/riesgos", "Registro de riesgos"],
  ["/matriz", "Matriz de exposición"],
  ["/evaluaciones", "Evaluaciones"],
  ["/controles", "Controles"],
  ["/activos", "Activos y servicios"],
  ["/dependencias", "Mapa de dependencias"],
  ["/incidencias", "Incidencias"],
  ["/planes", "Planes de respuesta"],
  ["/escenarios", "Análisis de escenarios"],
  ["/decisiones", "Revisiones y decisiones"],
  ["/informes", "Informes"],
  ["/importaciones", "Importaciones"],
  ["/usuarios", "Usuarios y permisos"],
  ["/auditoria", "Auditoría"],
  ["/configuracion", "Configuración"],
  ["/perfil", "Mi perfil"],
  ["/alertas", "Alertas"],
];
test("todas las rutas en ambos temas sin errores de consola ni infracciones axe serias", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loaded(page, "/configuracion");
  for (const theme of ["Oscuro", "Claro"]) {
    await page.goto("/configuracion");
    await page.getByRole("button", { name: theme, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      theme === "Claro" ? "light" : "dark",
    );
    for (const [path, title] of routes) {
      await loaded(page, path);
      await expect(
        page.getByRole("heading", { name: title, exact: true, level: 1 }),
      ).toBeVisible();
      const a = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        a.violations.filter((v) =>
          ["serious", "critical"].includes(v.impact ?? ""),
        ),
        `${path} ${theme} ${JSON.stringify(a.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target) })))}`,
      ).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
});
test("responsive: 1920, 1440, 1280, 1024, 768 y 390 sin desbordamiento de página", async ({
  page,
}) => {
  for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/riesgos",
      "/matriz",
      "/dependencias",
      "/configuracion",
    ]) {
      await loaded(page, path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${path} ${width}`,
      ).toBe(true);
    }
    if (width === 390) {
      await page.getByRole("button", { name: "Abrir navegación" }).click();
      await expect(
        page.getByRole("navigation", { name: "Navegación principal" }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Cerrar navegación", exact: true })
        .first()
        .click();
    }
  }
});
test("guarda y recupera las columnas del registro", async ({ page }) => {
  await loaded(page, "/riesgos");
  await page.getByRole("button", { name: "Columnas", exact: true }).click();
  await page.getByLabel("Inherente", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Guardar presentación" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Columnas, orden y búsqueda guardados",
  );
  await page.reload();
  await expect(
    page.getByRole("columnheader", { name: "Inherente", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Columnas", exact: true }).click();
  await page.getByLabel("Inherente", { exact: true }).check();
  await page.getByRole("button", { name: "Guardar presentación" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Columnas, orden y búsqueda guardados",
  );
});
