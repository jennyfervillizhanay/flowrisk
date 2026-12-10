export const roles = [
  "ADMIN",
  "RISK_MANAGER",
  "PMO_MANAGER",
  "PROJECT_MANAGER",
  "CONTROL_MANAGER",
  "AUDITOR",
  "VIEWER",
] as const;
export type Role = (typeof roles)[number];
export const permissions: Record<Role, string[]> = {
  ADMIN: [
    "risk.write",
    "risk.assess",
    "risk.approve",
    "control.write",
    "dependency.write",
    "action.write",
    "issue.write",
    "scenario.write",
    "report",
    "audit",
    "user.manage",
    "config.write",
  ],
  RISK_MANAGER: [
    "risk.write",
    "risk.assess",
    "risk.approve",
    "control.write",
    "dependency.write",
    "action.write",
    "issue.write",
    "scenario.write",
    "report",
    "audit",
  ],
  PMO_MANAGER: [
    "risk.write",
    "risk.assess",
    "risk.approve",
    "action.write",
    "issue.write",
    "scenario.write",
    "report",
    "audit",
  ],
  PROJECT_MANAGER: [
    "risk.write",
    "risk.assess",
    "action.write",
    "issue.write",
    "scenario.write",
    "report",
  ],
  CONTROL_MANAGER: ["control.write", "action.write", "report"],
  AUDITOR: ["report", "audit"],
  VIEWER: [],
};
export type Thresholds = { low: number; moderate: number; high: number };
export const defaultThresholds: Thresholds = { low: 4, moderate: 9, high: 15 };
export function severity(score: number, thresholds = defaultThresholds) {
  return score <= thresholds.low
    ? "Bajo"
    : score <= thresholds.moderate
      ? "Moderado"
      : score <= thresholds.high
        ? "Alto"
        : "Crítico";
}
export function exposure(p: number, i: number) {
  if (
    !Number.isInteger(p) ||
    !Number.isInteger(i) ||
    p < 1 ||
    p > 5 ||
    i < 1 ||
    i > 5
  )
    throw new Error("Los niveles deben estar entre 1 y 5");
  return p * i;
}
export const transitions: Record<string, string[]> = {
  Identificado: ["En evaluación", "Archivado"],
  "En evaluación": ["Evaluado", "Archivado"],
  Evaluado: [
    "En tratamiento",
    "En seguimiento",
    "Aceptado",
    "Materializado",
    "Archivado",
  ],
  "En tratamiento": ["En seguimiento", "Aceptado", "Materializado"],
  "En seguimiento": [
    "En evaluación",
    "En tratamiento",
    "Aceptado",
    "Materializado",
    "Cerrado",
  ],
  Aceptado: ["En evaluación", "Materializado", "Cerrado"],
  Materializado: ["Cerrado"],
  Cerrado: ["Archivado", "En evaluación"],
  Archivado: ["En evaluación"],
};
export type Edge = { sourceId: string; targetId: string };
// A → B means that B depends on A. Traversal therefore follows outgoing edges.
export function propagate(origin: string, edges: Edge[]) {
  const visited = new Set([origin]);
  const queue = [{ id: origin, path: [origin] }];
  const affected: { id: string; distance: number; path: string[] }[] = [];
  while (queue.length) {
    const current = queue.shift()!;
    for (const e of edges.filter((e) => e.sourceId === current.id)) {
      if (visited.has(e.targetId)) continue;
      visited.add(e.targetId);
      const path = [...current.path, e.targetId];
      affected.push({ id: e.targetId, distance: path.length - 1, path });
      queue.push({ id: e.targetId, path });
    }
  }
  return affected;
}
export function cycles(nodes: string[], edges: Edge[]) {
  const result: string[][] = [];
  const done = new Set<string>();
  const active = new Set<string>();
  const path: string[] = [];
  function visit(id: string) {
    if (active.has(id)) {
      result.push([...path.slice(path.indexOf(id)), id]);
      return;
    }
    if (done.has(id)) return;
    active.add(id);
    path.push(id);
    for (const e of edges.filter((e) => e.sourceId === id)) visit(e.targetId);
    path.pop();
    active.delete(id);
    done.add(id);
  }
  nodes.forEach(visit);
  return result;
}
export function controlMetrics(results: (string | undefined)[]) {
  const evaluated = results.filter((r) => r && r !== "No evaluado");
  return {
    total: results.length,
    evaluated: evaluated.length,
    effective: evaluated.filter((r) => r === "Efectivo").length,
    effectiveness: evaluated.length
      ? (evaluated.filter((r) => r === "Efectivo").length / evaluated.length) *
        100
      : null,
    coverage: results.length ? (evaluated.length / results.length) * 100 : null,
  };
}
export function safeCell(v: unknown) {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
