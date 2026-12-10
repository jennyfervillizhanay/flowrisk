import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as argon2 from "argon2";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const owners = [
  "Equipo de plataforma",
  "Oficina de riesgos",
  "Operaciones digitales",
  "Equipo de seguridad",
  "Oficina PMO",
  "Equipo de integraciones",
];
const categories = [
  "Tecnología",
  "Cronograma",
  "Presupuesto",
  "Alcance",
  "Calidad",
  "Recursos",
  "Proveedores",
  "Seguridad de la información",
  "Cumplimiento",
  "Integraciones",
  "Continuidad operativa",
  "Dependencias externas",
];
const subjects = [
  "Indisponibilidad del servicio",
  "Retraso de entrega del proveedor",
  "Caducidad de certificados",
  "Degradación de rendimiento",
  "Pérdida de integridad de datos",
  "Fallo de recuperación",
  "Cambio de contrato externo",
  "Vulnerabilidad sin remediar",
  "Capacidad operativa insuficiente",
  "Interrupción de integración",
  "Falta de trazabilidad",
  "Dependencia de componente obsoleto",
];
async function seed() {
  if (await db.workspace.count()) {
    console.log("Datos existentes conservados. No se repite la semilla.");
    return;
  }
  const creds = JSON.parse(
    readFileSync(resolve(__dirname, "../../.local/access.json"), "utf8"),
  ) as { email: string; password: string };
  const org = await db.organization.create({
    data: {
      id: "org-demo",
      name: "Organización de demostración",
      workspaces: {
        create: {
          id: "ws-demo",
          name: "Operaciones tecnológicas",
          config: {
            thresholds: { low: 4, moderate: 9, high: 15 },
            categories,
            reviewDays: 30,
          },
        },
      },
    },
  });
  void org;
  const w = "ws-demo";
  await db.user.create({
    data: {
      workspaceId: w,
      email: creds.email,
      name: "Administración",
      role: "ADMIN",
      title: "Responsable del espacio",
      department: "Gobernanza y riesgos",
      passwordHash: await argon2.hash(creds.password, {
        type: argon2.argon2id,
      }),
    },
  });
  const hash = await argon2.hash(randomBytes(32).toString("hex"));
  await db.user.createMany({
    data: [
      {
        id: "viewer-demo",
        workspaceId: w,
        email: "consulta@flowrisk.local",
        name: "Consulta de demostración",
        role: "VIEWER",
        passwordHash: hash,
      },
      {
        id: "auditor-demo",
        workspaceId: w,
        email: "auditoria@flowrisk.local",
        name: "Auditoría de demostración",
        role: "AUDITOR",
        passwordHash: hash,
      },
    ],
  });
  for (let i = 0; i < 12; i++)
    await db.project.create({
      data: {
        id: `pr-${i}`,
        workspaceId: w,
        name: [
          "Plataforma Atlas",
          "Portal de operaciones",
          "Migración de datos",
          "Identidad corporativa",
          "Continuidad digital",
          "Servicios de pago",
          "Observabilidad",
          "Conectividad regional",
          "Automatización interna",
          "Nube privada",
          "Canal de clientes",
          "Gobierno de datos",
        ][i],
        owner: owners[i % 6],
      },
    });
  for (let i = 0; i < 36; i++)
    await db.asset.create({
      data: {
        id: `as-${i}`,
        workspaceId: w,
        code: `AS-${String(i + 1).padStart(3, "0")}`,
        name: `${["API de operaciones", "Servicio de identidad", "Base de datos", "Proveedor cloud", "Pasarela de integración", "Motor de procesos"][i % 6]} · ${Math.floor(i / 6) + 1}`,
        type: [
          "Servicio",
          "Aplicación",
          "Sistema",
          "Proveedor",
          "Integración",
          "Componente",
        ][i % 6],
        description:
          "Elemento sintético del catálogo de dependencias de operaciones tecnológicas.",
        owner: owners[i % 6],
        criticality: 1 + (i % 5),
        projectId: `pr-${i % 12}`,
        x: (i % 6) * 280,
        y: Math.floor(i / 6) * 140,
      },
    });
  for (let i = 0; i < 30; i++)
    await db.dependency.create({
      data: {
        id: `dep-${i}`,
        workspaceId: w,
        sourceId: `as-${i}`,
        targetId: `as-${i + 1}`,
        type: i % 4 === 0 ? "Contractual" : "Técnica",
        description:
          "El destino necesita la disponibilidad del origen para completar sus operaciones.",
        criticality: 1 + (i % 5),
        owner: owners[i % 6],
      },
    });
  const reference = new Date("2026-12-06T12:00:00Z");
  for (let i = 0; i < 60; i++) {
    const p = 1 + ((i * 3) % 5),
      im = 1 + (Math.floor(i / 5) % 5);
    const status =
      i < 12
        ? "Materializado"
        : i > 55
          ? "Cerrado"
          : i % 3 === 0
            ? "En seguimiento"
            : "En tratamiento";
    await db.risk.create({
      data: {
        id: `risk-${i}`,
        workspaceId: w,
        code: `FR-${String(i + 1).padStart(3, "0")}`,
        title: `${subjects[i % 12]} · ${["Atlas", "Operaciones", "Datos", "Identidad", "Continuidad"][Math.floor(i / 12)]}`,
        cause:
          "Concentración de conocimiento y dependencia de un componente sin alternativa validada.",
        event: subjects[i % 12],
        consequence:
          "Interrupción del servicio comprometido, retraso de entregas y aumento de las tareas de recuperación.",
        category: categories[i % 12],
        owner: owners[i % 6],
        projectId: `pr-${i % 12}`,
        assetId: `as-${i % 36}`,
        status,
        strategy: i % 7 === 0 ? "Transferir" : "Mitigar",
        reviewAt: new Date(reference.getTime() + ((i % 15) - 4) * 86400000),
        createdAt: new Date("2026-06-15T10:00:00Z"),
      },
    });
    for (let m = 6; m < 12; m++) {
      const probability = m === 11 ? p : Math.min(5, p + (m % 2));
      await db.riskAssessment.create({
        data: {
          riskId: `risk-${i}`,
          kind: "residual",
          probability,
          impact: im,
          justification:
            "Evaluación sintética reproducible basada en la revisión mensual de exposición y controles documentados.",
          evidence: `Registro de demostración REV-${m + 1}-${i + 1}; no representa una organización real.`,
          controls: [],
          evaluator: owners[i % 6],
          createdAt: new Date(Date.UTC(2026, m, 1, 10)),
        },
      });
    }
    for (const kind of ["inherent", "target"])
      await db.riskAssessment.create({
        data: {
          riskId: `risk-${i}`,
          kind,
          probability:
            kind === "inherent" ? Math.min(5, p + 1) : Math.max(1, p - 1),
          impact: im,
          justification:
            kind === "inherent"
              ? "Exposición previa a considerar controles existentes en el entorno de demostración."
              : "Exposición prevista tras ejecutar y verificar el plan de respuesta propuesto.",
          evidence: "Caso sintético para validación de la metodología ordinal.",
          controls: [],
          evaluator: owners[i % 6],
          createdAt: new Date("2026-12-01T10:00:00Z"),
        },
      });
  }
  for (let i = 0; i < 25; i++) {
    await db.control.create({
      data: {
        id: `ct-${i}`,
        workspaceId: w,
        code: `CT-${String(i + 1).padStart(3, "0")}`,
        name: `${["Revisión de accesos", "Prueba de restauración", "Validación de despliegues", "Supervisión de capacidad", "Revisión de proveedor"][i % 5]} · ${Math.floor(i / 5) + 1}`,
        objective:
          "Reducir la exposición y aportar evidencia verificable del funcionamiento del proceso.",
        type: ["Preventivo", "Detectivo", "Correctivo"][i % 3],
        owner: owners[i % 6],
        procedure:
          "Revisar la muestra, ejecutar el procedimiento y documentar las desviaciones.",
        frequency: "Mensual",
        status: i < 20 ? "Implementado" : "En implantación",
        reviewAt: new Date(reference.getTime() + (i - 5) * 86400000),
        risks: {
          create: [{ riskId: `risk-${i}` }, { riskId: `risk-${i + 25}` }],
        },
        ...(i < 21
          ? {
              assessments: {
                create: {
                  result:
                    i < 15
                      ? "Efectivo"
                      : i < 19
                        ? "Parcialmente efectivo"
                        : "Inefectivo",
                  design: i < 19 ? "Adecuado" : "Inadecuado",
                  criterion:
                    "Muestra de diez ejecuciones completas con evidencia adjunta al procedimiento.",
                  evidence:
                    "Registro sintético de prueba de control. Sin documentación real de clientes.",
                  observations:
                    i < 15
                      ? "Muestra sin desviaciones."
                      : "Se requiere un plan de corrección y una nueva evaluación.",
                  evaluator: owners[i % 6],
                  createdAt: new Date("2026-12-02T10:00:00Z"),
                },
              },
            }
          : {}),
      },
    });
  }
  for (let i = 0; i < 40; i++)
    await db.responseAction.create({
      data: {
        id: `ac-${i}`,
        workspaceId: w,
        riskId: `risk-${i + 12}`,
        title: [
          "Validar alternativa de continuidad",
          "Ejecutar prueba de recuperación",
          "Actualizar componente",
          "Revisar acuerdo de servicio",
        ][i % 4],
        owner: owners[i % 6],
        strategy: "Mitigar",
        expectedResult:
          "Verificar una alternativa operativa y registrar una evaluación residual posterior.",
        dueAt: new Date(reference.getTime() + (i - 10) * 86400000),
        cost: 500 + i * 125,
        status: i < 8 ? "Completada" : i % 3 === 0 ? "En curso" : "Pendiente",
        evidence: i < 8 ? "Prueba sintética completada y revisada." : "",
        approvedBy: i < 20 ? "Oficina de riesgos" : null,
      },
    });
  for (let i = 0; i < 12; i++)
    await db.issue.create({
      data: {
        workspaceId: w,
        riskId: `risk-${i}`,
        title: subjects[i],
        description:
          "Materialización sintética registrada durante una prueba de continuidad.",
        confirmedImpact:
          "Interrupción de veinte minutos durante la ventana de prueba, sin datos reales afectados.",
        severity: i % 3 === 0 ? "Crítico" : "Alto",
        owner: owners[i % 6],
        dueAt: new Date(reference.getTime() + (i - 3) * 86400000),
        status: i < 3 ? "Cerrada" : "Abierta",
        resolution:
          i < 3 ? "Servicio restaurado y prueba posterior verificada." : "",
        closedAt: i < 3 ? reference : null,
      },
    });
  for (let i = 0; i < 6; i++)
    await db.decision.create({
      data: {
        workspaceId: w,
        riskId: `risk-${i + 12}`,
        type: "Revisión periódica",
        justification:
          "Se mantiene la respuesta propuesta; revisar evidencias y exposición al finalizar las acciones.",
        participants: owners.slice(0, 3).join(", "),
        actor: "Oficina de riesgos",
        nextReview: new Date("2026-12-20T12:00:00Z"),
      },
    });
  await db.auditEvent.create({
    data: {
      workspaceId: w,
      actor: "Instalación local",
      action: "Semilla sintética",
      entity: "Workspace",
      entityId: w,
      after: {
        projects: 12,
        risks: 60,
        assets: 36,
        dependencies: 30,
        controls: 25,
        actions: 40,
        issues: 12,
        assessments: 480,
      },
    },
  });
  console.log(
    "Semilla sintética creada: 12 proyectos, 60 riesgos, 36 activos, 30 dependencias, 25 controles, 40 acciones y 12 incidencias.",
  );
}
seed().finally(() => db.$disconnect());
