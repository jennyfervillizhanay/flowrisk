import { Thresholds, defaultThresholds, severity } from "./domain";
export type AlertRisk = {
  id: string;
  code: string;
  title: string;
  status: string;
  reviewAt: Date;
  assessments: {
    id: string;
    kind: string;
    probability: number;
    impact: number;
  }[];
};
export type AlertAction = {
  id: string;
  title: string;
  status: string;
  dueAt: Date;
};
export type AlertControl = {
  id: string;
  name: string;
  reviewAt: Date;
  assessments: { id: string; result: string }[];
};
export type AlertIssue = {
  id: string;
  title: string;
  status: string;
  severity: string;
};
type Alert = {
  id: string;
  title: string;
  detail: string;
  severity: string;
  route: string;
  riskId?: string;
  type: string;
};
export function deriveAlerts(
  risks: AlertRisk[],
  actions: AlertAction[],
  controls: AlertControl[],
  issues: AlertIssue[],
  thresholds: Thresholds = defaultThresholds,
) {
  const result: Alert[] = [];
  const now = new Date();
  const active = risks.filter(
    (r) => !["Cerrado", "Archivado", "Materializado"].includes(r.status),
  );
  for (const r of active) {
    const assessments = r.assessments.filter((a) => a.kind === "residual");
    const a = assessments[0];
    const previous = assessments[1];
    const score = a ? a.probability * a.impact : null;
    if (score !== null && severity(score, thresholds) === "Crítico")
      result.push({
        id: `risk:${r.id}:${a.id}`,
        type: "critical",
        title: r.title,
        detail: `${r.code} · Exposición residual ${score}/25`,
        severity: "Crítico",
        route: "/riesgos",
        riskId: r.id,
      });
    if (
      a &&
      previous &&
      a.probability * a.impact > previous.probability * previous.impact
    )
      result.push({
        id: `increase:${r.id}:${a.id}`,
        type: "increase",
        title: r.title,
        detail: `Exposición residual: ${previous.probability * previous.impact} → ${score}`,
        severity: "Alto",
        route: "/evaluaciones",
        riskId: r.id,
      });
    if (!a || r.reviewAt < now)
      result.push({
        id: `review:${r.id}:${r.reviewAt.toISOString()}`,
        type: "review",
        title: r.title,
        detail: !a
          ? "Sin evaluación residual"
          : `Revisión vencida · ${r.reviewAt.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })}`,
        severity: "Moderado",
        route: "/evaluaciones",
        riskId: r.id,
      });
  }
  for (const a of actions)
    if (a.status !== "Completada" && a.dueAt < now)
      result.push({
        id: `action:${a.id}:${a.dueAt.toISOString()}`,
        type: "overdue",
        title: a.title,
        detail: `Acción vencida · ${a.dueAt.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })}`,
        severity: "Alto",
        route: "/planes",
      });
  for (const c of controls) {
    if (c.assessments[0]?.result === "Inefectivo")
      result.push({
        id: `control:${c.id}:${c.assessments[0].id}`,
        type: "control",
        title: c.name,
        detail: "Última evaluación: inefectivo",
        severity: "Alto",
        route: "/controles",
      });
    else if (c.reviewAt < now || !c.assessments.length)
      result.push({
        id: `control-review:${c.id}:${c.reviewAt.toISOString()}`,
        type: "control",
        title: c.name,
        detail: "Control pendiente de revisión",
        severity: "Moderado",
        route: "/controles",
      });
  }
  for (const i of issues)
    if (i.status !== "Cerrada")
      result.push({
        id: `issue:${i.id}`,
        type: "issue",
        title: i.title,
        detail: "Incidencia pendiente de resolución",
        severity: i.severity,
        route: "/incidencias",
      });
  const order: Record<string, number> = {
    Crítico: 0,
    Alto: 1,
    Moderado: 2,
    Bajo: 3,
  };
  return result.sort(
    (a, b) => (order[a.severity] ?? 4) - (order[b.severity] ?? 4),
  );
}
