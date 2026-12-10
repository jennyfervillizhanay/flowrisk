import { Risk, State } from "./types";
export const date = (v: string) =>
  new Date(v).toLocaleDateString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
export const datetime = (v: string) =>
  new Date(v).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export const number = (v: number) =>
  new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(v);
export const money = (v: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    v,
  );
export const latest = (r: Risk, kind = "residual") =>
  r.assessments.find((a) => a.kind === kind);
export const score = (r: Risk, kind = "residual") => {
  const a = latest(r, kind);
  return a ? a.probability * a.impact : null;
};
export const active = (r: Risk) =>
  !["Cerrado", "Archivado", "Materializado"].includes(r.status);
export function level(n: number | null, state: State) {
  if (n === null) return "Sin evaluar";
  const t = state.workspace.config.thresholds;
  return n <= t.low
    ? "Bajo"
    : n <= t.moderate
      ? "Moderado"
      : n <= t.high
        ? "Alto"
        : "Crítico";
}
export const tone = (s: string) =>
  ({
    Crítico: "critical",
    Alto: "high",
    Moderado: "moderate",
    Bajo: "low",
    Efectivo: "high",
    Inefectivo: "critical",
    "Parcialmente efectivo": "moderate",
    Completada: "high",
    Cerrada: "low",
  })[s] ?? "neutral";
export type Alert = {
  id: string;
  title: string;
  detail: string;
  severity: string;
  route: string;
  riskId?: string;
};
export function alerts(s: State): Alert[] {
  return s.alerts;
}
