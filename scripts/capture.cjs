const { chromium, request } = require("playwright");
const fs = require("node:fs");
let activeBrowser;
(async () => {
  const origin = process.env.CAPTURE_URL || "http://localhost:5193";
  const creds = JSON.parse(fs.readFileSync(".local/access.json", "utf8"));
  const api = await request.newContext({ baseURL: origin });
  const login = await api.post("/api/auth/login", { data: creds });
  if (!login.ok()) throw new Error("No se puede iniciar la sesión de captura");
  const { csrf, user } = await login.json();
  let state = await (await api.get("/api/state")).json();
  if (!state.scenarios.length) {
    await api.post("/api/scenarios", {
      headers: { "X-CSRF-Token": csrf },
      data: {
        name: "Interrupción de proveedor · continuidad",
        hypothesis:
          "El servicio de origen queda indisponible durante una ventana operativa; se revisa el alcance potencial de sus dependencias.",
        assetId: "as-28",
        probability: 4,
        impact: 5,
      },
    });
    state = await (await api.get("/api/state")).json();
  }
  const browser = await chromium.launch({ headless: true });
  activeBrowser = browser;
  const context = await browser.newContext({
    storageState: await api.storageState(),
    viewport: { width: 1920, height: 1200 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `docs/captures/${name}.png`,
      fullPage: false,
    });
  };
  const visit = async (path) => {
    await page.goto(origin + path);
    await page.locator(".main-content h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  await api.patch("/api/preferences", {
    headers: { "X-CSRF-Token": csrf },
    data: { theme: "dark", collapsed: false },
  });
  if (!process.env.CAPTURE_TAIL) {
    await visit("/");
    await shot("vista-general-oscura");
    for (const [route, name] of [
      ["/riesgos", "registro-riesgos"],
      ["/matriz", "matriz"],
      ["/evaluaciones", "evaluaciones"],
      ["/controles", "controles"],
      ["/activos", "activos"],
      ["/dependencias", "dependencias"],
      ["/planes", "planes-respuesta"],
      ["/incidencias", "incidencias"],
      ["/escenarios", "escenarios"],
      ["/decisiones", "revisiones"],
      ["/informes", "informes"],
      ["/configuracion", "configuracion"],
      ["/perfil", "perfil"],
      ["/importaciones", "importaciones"],
      ["/usuarios", "usuarios"],
      ["/auditoria", "auditoria"],
      ["/alertas", "alertas"],
    ]) {
      await visit(route);
      if (route === "/dependencias")
        await page.locator(".react-flow__node").last().waitFor();
      await shot(name);
    }
  }
  await api.patch("/api/preferences", {
    headers: { "X-CSRF-Token": csrf },
    data: { theme: "light", collapsed: false },
  });
    for (const [route, name] of [
      ["/riesgos", "registro-riesgos"],
      ["/matriz", "matriz"],
      ["/evaluaciones", "evaluaciones"],
      ["/controles", "controles"],
      ["/activos", "activos"],
      ["/dependencias", "dependencias"],
      ["/planes", "planes-respuesta"],
      ["/incidencias", "incidencias"],
      ["/escenarios", "escenarios"],
      ["/decisiones", "revisiones"],
      ["/informes", "informes"],
      ["/configuracion", "configuracion"],
      ["/perfil", "perfil"],
      ["/importaciones", "importaciones"],
      ["/usuarios", "usuarios"],
      ["/auditoria", "auditoria"],
      ["/alertas", "alertas"],
    ]) {
      await visit(route);
      if (route === "/dependencias")
        await page.locator(".react-flow__node").last().waitFor();
      await shot(`${name}-claro`);
    }
  await api.patch("/api/preferences", {
    headers: { "X-CSRF-Token": csrf },
    data: { theme: "dark", collapsed: false },
  });

  await visit("/riesgos");
  await page
    .getByRole("textbox", { name: "Buscar en el registro" })
    .fill("FR-013");
  await page.getByRole("button", { name: "FR-013", exact: true }).click();
  await page.getByRole("button", { name: "Evaluaciones", exact: true }).click();
  await shot("evaluacion-riesgo");
  await page.keyboard.press("Escape");
  await visit("/dependencias");
  await page.getByLabel("Elemento de origen").selectOption("as-28");
  await page.getByText("2", { exact: true }).first().waitFor();
  await shot("propagacion");
  await visit("/escenarios");
  await page
    .getByRole("button", { name: state.scenarios[0].name, exact: true })
    .click();
  await shot("resultado-escenario");
  await page.keyboard.press("Escape");
  await visit("/configuracion");
  await page.getByRole("button", { name: "Claro", exact: true }).click();
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "light",
  );
  await visit("/");
  await shot("vista-general-clara");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  await shot("vista-general-movil");
  await page.setViewportSize({ width: 1920, height: 1200 });
  await visit("/configuracion");
  await page.getByRole("button", { name: "Oscuro", exact: true }).click();
  for (const format of ["pdf", "xlsx"]) {
    const r = await api.get(`/api/reports/export?format=${format}`);
    if (!r.ok()) throw new Error(`Error exportando ${format}`);
    fs.writeFileSync(`examples/FlowRisk-riesgos.${format}`, await r.body());
  }
  await api.patch("/api/preferences", {
    headers: { "X-CSRF-Token": csrf },
    data: {
      theme: user.preferences.theme ?? "dark",
      collapsed: user.preferences.collapsed ?? false,
    },
  });
  await api.dispose();
  await context.close();
  const loggedOut = await browser.newPage({
    viewport: { width: 1920, height: 1200 },
  });
  await loggedOut.goto(origin);
  await loggedOut
    .getByRole("heading", { name: "Accede a tu espacio" })
    .waitFor();
  await loggedOut.evaluate(() => document.fonts.ready);
  await loggedOut.screenshot({
    path: "docs/captures/login.png",
    fullPage: false,
  });
  await browser.close();
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Capturas reales y ejemplos PDF/XLSX generados sin errores de ejecución.",
  );
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await activeBrowser?.close();
  });
