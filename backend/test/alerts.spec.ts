import { describe, test, expect } from "@jest/globals";
import {
  AlertAction,
  AlertControl,
  AlertIssue,
  AlertRisk,
  deriveAlerts,
} from "../src/alerts";
import { defaultThresholds } from "../src/domain";

function risk({
  id = "risk-1",
  status = "En tratamiento",
  assessments = [],
  reviewAt = new Date("2026-12-20T12:00:00Z"),
}: {
  id?: string;
  status?: string;
  assessments?: { kind: string; probability: number; impact: number; id?: string }[];
  reviewAt?: Date;
}): AlertRisk {
  return {
    id,
    code: id,
    title: `Riesgo ${id}`,
    status,
    assessments: assessments.map((a) => ({
      id: a.id ?? `assess-${id}`,
      riskId: id,
      kind: a.kind,
      probability: a.probability,
      impact: a.impact,
      justification: "",
      evidence: "",
      controls: [],
      evaluator: "",
      createdAt: new Date().toISOString(),
    })),
    reviewAt,
  };
}

function action({
  id = "action-1",
  status = "Pendiente",
  dueAt = new Date("2026-11-01T00:00:00Z"),
}: { id?: string; status?: string; dueAt?: Date } = {}): AlertAction {
  return { id, title: `Acción ${id}`, status, dueAt };
}

function control({
  id = "control-1",
  assessments = [],
  reviewAt = new Date("2026-12-20T12:00:00Z"),
}: { id?: string; assessments?: { result: string; id?: string }[]; reviewAt?: Date } = {}): AlertControl {
  return {
    id,
    name: `Control ${id}`,
    assessments: assessments.map((a) => ({
      id: a.id ?? `cassess-${id}`,
      controlId: id,
      result: a.result,
      design: "",
      criterion: "",
      evidence: "",
      observations: "",
      evaluator: "",
      createdAt: new Date().toISOString(),
    })),
    reviewAt,
  };
}

function issue({
  id = "issue-1",
  status = "Abierta",
}: { id?: string; status?: string } = {}): AlertIssue {
  return { id, title: `Incidencia ${id}`, status, severity: "Moderado" };
}

describe("deriveAlerts", () => {
  test("no genera alertas sin datos", () => {
    expect(deriveAlerts([], [], [], [], defaultThresholds)).toEqual([]);
  });

  test("alerta crítica por exposición residual >= 16", () => {
    const risks = [risk({ assessments: [{ kind: "residual", probability: 4, impact: 5 }] })];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "critical" && a.severity === "Crítico")).toBe(true);
    expect(alerts[0].detail).toContain("20/25");
  });

  test("no genera alerta crítica cuando la exposición es <= 15", () => {
    const risks = [risk({ assessments: [{ kind: "residual", probability: 3, impact: 5 }] })];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "critical")).toBe(false);
  });

  test("alerta de incremento cuando la exposición residual aumenta", () => {
    const risks = [
      risk({
        assessments: [
          { kind: "residual", probability: 4, impact: 4, id: "a-curr" },
          { kind: "residual", probability: 3, impact: 4, id: "a-prev" },
        ],
      }),
    ];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "increase")).toBe(true);
    expect(alerts.find((a) => a.type === "increase")?.detail).toContain("12 → 16");
  });

  test("no genera alerta de incremento si la exposición baja o se mantiene", () => {
    const risks = [
      risk({
        assessments: [
          { kind: "residual", probability: 3, impact: 4, id: "a-curr" },
          { kind: "residual", probability: 4, impact: 4, id: "a-prev" },
        ],
      }),
    ];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "increase")).toBe(false);
  });

  test("alerta de revisión cuando no hay evaluación residual", () => {
    const risks = [risk({ assessments: [] })];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "review")).toBe(true);
  });

  test("alerta de revisión cuando la fecha de revisión está vencida", () => {
    const risks = [
      risk({
        assessments: [{ kind: "residual", probability: 2, impact: 2 }],
        reviewAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "review")).toBe(true);
  });

  test("no genera alerta de revisión si hay evaluación y fecha futura", () => {
    const risks = [
      risk({
        assessments: [{ kind: "residual", probability: 2, impact: 2 }],
        reviewAt: new Date("2030-12-20T12:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "review")).toBe(false);
  });

  test("alerta de acción vencida", () => {
    const actions = [
      action({
        status: "Pendiente",
        dueAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts([], actions, [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "overdue")).toBe(true);
  });

  test("no genera alerta de acción vencida si está completada", () => {
    const actions = [
      action({
        status: "Completada",
        dueAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts([], actions, [], [], defaultThresholds);
    expect(alerts.some((a) => a.type === "overdue")).toBe(false);
  });

  test("alerta de control ineficaz", () => {
    const controls = [control({ assessments: [{ result: "Inefectivo" }] })];
    const alerts = deriveAlerts([], [], controls, [], defaultThresholds);
    expect(alerts.some((a) => a.type === "control" && a.severity === "Alto")).toBe(true);
  });

  test("alerta de control pendiente de revisión", () => {
    const controls = [
      control({
        assessments: [{ result: "Efectivo" }],
        reviewAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts([], [], controls, [], defaultThresholds);
    expect(alerts.some((a) => a.type === "control" && a.severity === "Moderado")).toBe(true);
  });

  test("alerta de control sin evaluaciones", () => {
    const controls = [control({ assessments: [] })];
    const alerts = deriveAlerts([], [], controls, [], defaultThresholds);
    expect(alerts.some((a) => a.type === "control")).toBe(true);
  });

  test("no genera alerta de control si es efectivo y tiene revisión futura", () => {
    const controls = [
      control({
        assessments: [{ result: "Efectivo" }],
        reviewAt: new Date("2030-12-20T12:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts([], [], controls, [], defaultThresholds);
    expect(alerts.some((a) => a.type === "control")).toBe(false);
  });

  test("alerta de incidencia abierta", () => {
    const issues = [issue({ status: "Abierta" })];
    const alerts = deriveAlerts([], [], [], issues, defaultThresholds);
    expect(alerts.some((a) => a.type === "issue")).toBe(true);
  });

  test("no genera alerta de incidencia cerrada", () => {
    const issues = [issue({ status: "Cerrada" })];
    const alerts = deriveAlerts([], [], [], issues, defaultThresholds);
    expect(alerts.some((a) => a.type === "issue")).toBe(false);
  });

  test("excluye riesgos Materializado, Cerrado y Archivado del cálculo de alertas", () => {
    const risks = [
      risk({ id: "r1", status: "Materializado", assessments: [{ kind: "residual", probability: 5, impact: 5 }] }),
      risk({ id: "r2", status: "Cerrado", assessments: [{ kind: "residual", probability: 5, impact: 5 }] }),
      risk({ id: "r3", status: "Archivado", assessments: [{ kind: "residual", probability: 5, impact: 5 }] }),
      risk({ id: "r4", status: "En tratamiento", assessments: [{ kind: "residual", probability: 5, impact: 5 }] }),
    ];
    const alerts = deriveAlerts(risks, [], [], [], defaultThresholds);
    const riskAlerts = alerts.filter((a) => a.riskId);
    expect(riskAlerts.map((a) => a.riskId)).toEqual(["r4"]);
  });

  test("ordena alertas por severidad: Crítico, Alto, Moderado, Bajo", () => {
    const risks = [
      risk({ id: "r1", assessments: [{ kind: "residual", probability: 4, impact: 5 }] }),
      risk({ id: "r2", assessments: [{ kind: "residual", probability: 5, impact: 5 }] }),
    ];
    const actions = [
      action({
        status: "Pendiente",
        dueAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    const alerts = deriveAlerts(risks, actions, [], [], defaultThresholds);
    const severities = alerts.map((a) => a.severity);
    expect(severities[0]).toBe("Crítico");
    expect(severities).toEqual([...severities].sort((a, b) => {
      const order: Record<string, number> = { Crítico: 0, Alto: 1, Moderado: 2, Bajo: 3 };
      return (order[a] ?? 4) - (order[b] ?? 4);
    }));
  });
});