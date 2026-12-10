const {
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
  chmodSync,
  openSync,
  fsyncSync,
  closeSync,
} = require("node:fs");
const { resolve } = require("node:path");
const { randomBytes } = require("node:crypto");
const { createInterface } = require("node:readline/promises");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const argon2 = require("argon2");

const ROOT = resolve(__dirname, "..");
const ACCESS_FILE = resolve(ROOT, ".local", "access.json");
const ADMIN_EMAIL = "admin@flowrisk.local";

async function confirmReset() {
  const ui = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await ui.question(
      "¿Restablecer la cuenta inicial e invalidar sus sesiones? [s/N] ",
    );
    return ["s", "sí", "si"].includes(answer.trim().toLowerCase());
  } finally {
    ui.close();
  }
}

function readAccess() {
  if (!existsSync(ACCESS_FILE))
    throw new Error("No existe el archivo local de acceso.");
  const access = JSON.parse(readFileSync(ACCESS_FILE, "utf8"));
  if (
    !access ||
    typeof access.email !== "string" ||
    access.email.trim().toLowerCase() !== ADMIN_EMAIL
  )
    throw new Error("La cuenta administrativa no es válida.");
  return access;
}

function getDatabaseUrl() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL no está configurada.");
  const url = new URL(connectionString);
  if (!["postgresql:", "postgres:"].includes(url.protocol)) {
    throw new Error("La conexión PostgreSQL no es válida.");
  }
  return connectionString;
}

function writeAccessAtomically(email, password) {
  const temporaryFile = `${ACCESS_FILE}.${randomBytes(8).toString("hex")}.tmp`;
  let descriptor;
  try {
    writeFileSync(
      temporaryFile,
      `${JSON.stringify({ email, password }, null, 2)}\n`,
      { encoding: "utf8", mode: 0o600, flag: "wx" },
    );
    descriptor = openSync(temporaryFile, "r");
    fsyncSync(descriptor);
    closeSync(descriptor);
    descriptor = undefined;
    chmodSync(temporaryFile, 0o600);
  } catch (error) {
    if (descriptor !== undefined) closeSync(descriptor);
    if (existsSync(temporaryFile)) unlinkSync(temporaryFile);
    throw error;
  }
  return temporaryFile;
}

async function main() {
  const confirmed = await confirmReset();
  if (!confirmed) {
    console.log("Operación cancelada.");
    return;
  }
  const access = readAccess();
  const connectionString = getDatabaseUrl();
  const password = randomBytes(32).toString("base64url");
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  let temporaryFile;
  let databaseUpdated = false;
  try {
    const user = await db.user.findUnique({
      where: { email: access.email },
      select: { id: true, role: true, active: true },
    });
    if (!user || user.role !== "ADMIN" || !user.active)
      throw new Error(
        "La cuenta administrativa no existe o no está activa.",
      );

    temporaryFile = writeAccessAtomically(access.email, password);
    await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      db.session.deleteMany({
        where: { userId: user.id },
      }),
    ]);
    databaseUpdated = true;
    renameSync(temporaryFile, ACCESS_FILE);
    chmodSync(ACCESS_FILE, 0o600);
    temporaryFile = undefined;
    console.log(
      "Credencial renovada correctamente en .local/access.json.",
    );
    console.log(
      "Las sesiones anteriores han sido invalidadas.",
    );
  } finally {
    if (
      temporaryFile &&
      existsSync(temporaryFile) &&
      !databaseUpdated
    )
      unlinkSync(temporaryFile);
    if (
      temporaryFile &&
      existsSync(temporaryFile) &&
      databaseUpdated
    )
      process.exitCode = 1;
    await db.$disconnect();
  }
}

main().catch((error) => {
  const safeName = error instanceof Error ? error.name : "Error";
  console.error(
    `No se pudo completar la renovación (${safeName}).`,
  );
  console.error(
    "Comprueba la configuración local, la cuenta administrativa y el servicio PostgreSQL.",
  );

  process.exitCode = 1;
});
