import { readFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
const config = Object.fromEntries(
  readFileSync(".env", "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1)];
    }),
);
const name = `flowrisk_test_${Date.now()}`;
const url = new URL(config.DATABASE_URL);
url.pathname = "/" + name;
const env = {
  ...process.env,
  ...config,
  DATABASE_URL: url.toString(),
  PORT: "8103",
  APP_ORIGIN: "http://127.0.0.1:5203",
  API_TARGET: "http://127.0.0.1:8103",
  TEST_API_URL: "http://127.0.0.1:8103",
  TEST_WEB_URL: "http://127.0.0.1:5203",
};
function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, ...options });
  if (r.status !== 0) throw new Error(`${cmd} ha fallado`);
}
async function wait(url) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("El servicio de pruebas no ha arrancado");
}
let api, web;
try {
  run("docker", [
    "compose",
    "exec",
    "-T",
    "db",
    "createdb",
    "-U",
    "flowrisk",
    name,
  ]);
  run("node", ["../node_modules/prisma/build/index.js", "migrate", "deploy"], {
    cwd: "backend",
  });
  run("node", ["backend/dist/seed.js"]);
  api = spawn("node", ["backend/dist/main.js"], { env, stdio: "ignore" });
  web = spawn(
    "node",
    [
      "node_modules/vite/bin/vite.js",
      "frontend",
      "--host",
      "127.0.0.1",
      "--port",
      "5203",
      "--strictPort",
    ],
    { env, stdio: "ignore" },
  );
  await Promise.all([
    wait("http://127.0.0.1:8103/api/health"),
    wait("http://127.0.0.1:5203"),
  ]);
  run("npx", ["playwright", "test", "api.spec.ts"], {
    env: { ...env, PLAYWRIGHT_HTML_OUTPUT_DIR: "playwright-report/api" },
  });
  const stopping = api;
  const stopped = new Promise((resolve) => stopping.once("exit", resolve));
  stopping.kill();
  await stopped;
  api = spawn("node", ["backend/dist/main.js"], { env, stdio: "ignore" });
  await wait("http://127.0.0.1:8103/api/health");
  run("npx", ["playwright", "test", "ui.spec.ts"], {
    env: { ...env, PLAYWRIGHT_HTML_OUTPUT_DIR: "playwright-report/ui" },
  });
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  api?.kill();
  web?.kill();
  if (/^flowrisk_test_\d+$/.test(name))
    spawnSync(
      "docker",
      [
        "compose",
        "exec",
        "-T",
        "db",
        "dropdb",
        "-U",
        "flowrisk",
        "--force",
        name,
      ],
      { stdio: "inherit" },
    );
}
