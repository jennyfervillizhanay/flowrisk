import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Layers3,
  TriangleAlert,
  ShieldCheck,
  Box,
  Clock3,
  CircleCheck,
  Info,
} from "lucide-react";

import { useApp } from "../app/context";
import {
  active,
  score,
  level,
  number,
  alerts,
} from "../services/domain";
import { Panel, Help } from "../components/ui";
import { Matrix } from "./matrix";

function severityClass(severity: string): string {
  switch (severity) {
    case "Crítico":
      return "critical";
    case "Alto":
      return "high";
    case "Moderado":
      return "moderate";
    case "Bajo":
      return "low";
    default:
      return "";
  }
}

const RISK_COLORS: Record<string, string> = {
  Crítico: "var(--risk-critical)",
  Alto: "var(--risk-high)",
  Moderado: "var(--risk-moderate)",
  Bajo: "var(--risk-low)",
  "Sin evaluar": "var(--muted)",
};

export function Dashboard() {
  const { state, user, openRisk } = useApp();
  const [period, setPeriod] = useState("6M");

  const risks = state.risks.filter(active);

  const evaluated = state.controls.filter(
    (control) =>
      control.assessments[0] &&
      control.assessments[0].result !== "No evaluado",
  );

  const effective = evaluated.filter(
    (control) =>
      control.assessments[0].result === "Efectivo",
  );

  const distribution = [
    "Crítico",
    "Alto",
    "Moderado",
    "Bajo",
    "Sin evaluar",
  ]
    .map((name) => ({
      name,
      value: risks.filter(
        (risk) => level(score(risk), state) === name,
      ).length,
    }))
    .filter(
      (item) =>
        item.name !== "Sin evaluar" || item.value > 0,
    );

  const dates = [
    ...new Set(
      state.risks.flatMap((risk) =>
        risk.assessments
          .filter(
            (assessment) =>
              assessment.kind === "residual",
          )
          .map(
            (assessment) =>
              assessment.createdAt.slice(0, 7),
          ),
      ),
    ),
  ].sort();

  const history = dates
    .slice(period === "3M" ? -3 : -6)
    .map((month) => ({
      month: new Date(
        `${month}-15`,
      ).toLocaleDateString("es-ES", {
        month: "short",
      }),
      value: state.risks.filter((risk) => {
        const assessment = risk.assessments
          .filter(
            (item) =>
              item.kind === "residual" &&
              item.createdAt.slice(0, 7) <= month,
          )
          .sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt),
          )[0];

        return (
          assessment &&
          assessment.probability *
            assessment.impact >
            state.workspace.config.thresholds.moderate
        );
      }).length,
    }));

  const priority = alerts(state).filter(
    (alert) =>
      !user.preferences.acknowledged?.includes(alert.id),
  );

  const criticalCount =
    distribution.find(
      (item) => item.name === "Crítico",
    )?.value ?? 0;

  const cardData = [
    {
      name: "Riesgos activos",
      value: risks.length,
      detail:
        "En evaluación, tratamiento o seguimiento",
      icon: Layers3,
      tone: "active",
    },
    {
      name: "Riesgos críticos",
      value: criticalCount,
      detail: `Exposición residual > ${state.workspace.config.thresholds.high}`,
      icon: TriangleAlert,
      tone: "orange",
    },
    {
      name: "Controles efectivos",
      value: evaluated.length
        ? number(
            (effective.length / evaluated.length) * 100,
          ) + " %"
        : "Sin evaluar",
      detail: `${effective.length} efectivos de ${evaluated.length} evaluados`,
      icon: ShieldCheck,
      tone: "lime",
    },
    {
      name: "Activos monitorizados",
      value: state.assets.length,
      detail: "Elementos registrados en el catálogo",
      icon: Box,
      tone: "mineral",
    },
  ];

  const controlStats = [
    {
      name: "Implementados",
      count: state.controls.filter(
        (control) =>
          control.status === "Implementado",
      ).length,
      icon: ShieldCheck,
      color: "lime",
    },
    {
      name: "En implantación",
      count: state.controls.filter(
        (control) =>
          control.status !== "Implementado",
      ).length,
      icon: Clock3,
      color: "mineral",
    },
    {
      name: "Evaluados",
      count: evaluated.length,
      icon: CircleCheck,
      color: "violet",
    },
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Hola, {user.name.split(" ")[0]}</h1>

          <p>
            Resumen de riesgos, controles y estado de
            la organización.
          </p>
        </div>

        <div className="scope-label">
          <Clock3 size={17} />

          Estado actual

          <span>·</span>

          {new Date().toLocaleDateString("es-ES", {
            timeZone: "Europe/Madrid",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })}
        </div>
      </div>

      <div className="kpi-grid">
        {cardData.map((card) => (
          <article
            className={`panel kpi ${card.tone}`}
            key={card.name}
          >
            <div className="kpi-main">
              <span className="kpi-icon">
                <card.icon
                  size={29}
                  strokeWidth={1.6}
                />
              </span>

              <div>
                <h2>{card.name}</h2>

                <strong>{card.value}</strong>
              </div>
            </div>

            <p>{card.detail}</p>
          </article>
        ))}
      </div>

      <div className="analytics-grid">
        <Panel
          title="Evolución del riesgo"
          tools={
            <div className="segmented">
              {["3M", "6M"].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={
                    item === period ? "selected" : ""
                  }
                  aria-pressed={item === period}
                  onClick={() => setPeriod(item)}
                >
                  {item}
                </button>
              ))}

              <Help text="Número de riesgos con última evaluación residual alta o crítica al cierre de cada mes. Incluye todos los estados del registro; no suma puntuaciones ordinales." />
            </div>
          }
        >
          <p className="chart-caption">
            Riesgos con evaluación alta o crítica ·
            histórico sintético persistido
          </p>

          <div
            className="chart"
            role="img"
            aria-label={history
              .map(
                (item) =>
                  `${item.month}: ${item.value} riesgos`,
              )
              .join("; ")}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <AreaChart
                data={history}
                margin={{
                  top: 15,
                  right: 10,
                  bottom: 0,
                  left: -20,
                }}
              >
                <defs>
                  <linearGradient
                    id="exposureFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="var(--brand-lime)"
                      stopOpacity={0.36}
                    />

                    <stop
                      offset="100%"
                      stopColor="var(--brand-lime)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                  vertical={false}
                />

                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "var(--muted)",
                    fontSize: 12,
                  }}
                />

                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "var(--muted)",
                    fontSize: 12,
                  }}
                />

                <Tooltip
                  contentStyle={{
                    background:
                      "var(--tooltip-background)",
                    border:
                      "1px solid var(--tooltip-border)",
                    borderRadius: 10,
                    color: "var(--tooltip-value)",
                    padding: 12,
                  }}
                  labelStyle={{
                    color: "var(--tooltip-label)",
                  }}
                  itemStyle={{
                    color: "var(--tooltip-value)",
                  }}
                  cursor={{
                    stroke: "var(--muted)",
                    strokeDasharray: "4 4",
                  }}
                  formatter={(value) => [
                    value,
                    "Riesgos altos o críticos",
                  ]}
                />

                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="var(--lime)"
                  strokeWidth={2.5}
                  fill="url(#exposureFill)"
                  dot={{
                    r: 4,
                    fill: "var(--lime)",
                    strokeWidth: 0,
                  }}
                  activeDot={{
                    r: 6,
                    fill: "var(--bg)",
                    stroke: "var(--lime)",
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Distribución del riesgo"
          tools={
            <Help text="Riesgos activos según su última evaluación residual. Cada riesgo pertenece a una única categoría." />
          }
        >
          <div className="distribution">
            <div
              className="donut"
              role="img"
              aria-label={distribution
                .map(
                  (item) =>
                    `${item.name}: ${item.value}`,
                )
                .join("; ")}
            >
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <PieChart>
                  <Pie
                    data={distribution}
                    innerRadius="73%"
                    outerRadius="95%"
                    dataKey="value"
                    startAngle={225}
                    endAngle={-45}
                    paddingAngle={4}
                    cornerRadius={5}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {distribution.map((item) => (
                      <Cell
                        key={item.name}
                        fill={
                          RISK_COLORS[item.name] ??
                          "var(--muted)"
                        }
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div className="donut-label">
                <strong>{risks.length}</strong>

                <span>riesgos activos</span>
              </div>
            </div>

            <div className="distribution-legend">
              {distribution.map((item) => (
                <div key={item.name}>
                  <i
                    aria-hidden="true"
                    style={{
                      background:
                        RISK_COLORS[item.name] ??
                        "var(--muted)",
                    }}
                  />

                  <span>{item.name}</span>

                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>

          <p className="chart-caption">
            Exposición residual · escala ordinal 1–25
          </p>
        </Panel>
      </div>

      <div className="bottom-grid">
        <Matrix compact />

        <Panel
          title="Estado de controles"
          tools={
            <Help text="La implantación y la eficacia se miden por separado. La cobertura indica cuántos controles tienen evaluación." />
          }
        >
          <div className="control-stats">
            {controlStats.map((control) => {
              const percentage = state.controls.length
                ? (control.count /
                    state.controls.length) *
                  100
                : 0;

              return (
                <div
                  className="control-stat"
                  key={control.name}
                >
                  <span
                    className={`round-icon ${control.color}`}
                  >
                    <control.icon size={23} />
                  </span>

                  <div>
                    <div>
                      <span>{control.name}</span>

                      <strong>
                        {state.controls.length
                          ? `${number(percentage)} %`
                          : "—"}
                      </strong>
                    </div>

                    <div
                      className="progress"
                      role="progressbar"
                      aria-label={control.name}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percentage}
                    >
                      <span
                        className={control.color}
                        style={{
                          width: `${percentage}%`,
                        }}
                      />
                    </div>

                    <small>
                      {control.count} de{" "}
                      {state.controls.length} controles
                    </small>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel
          title="Alertas prioritarias"
          tools={
            <Link
              className="text-button"
              to="/alertas"
            >
              Ver todas
            </Link>
          }
        >
          <div className="alert-list">
            {priority.slice(0, 3).map((alert) => {
              const severity = severityClass(
                alert.severity,
              );

              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() =>
                    alert.riskId
                      ? openRisk(alert.riskId)
                      : window.location.assign(
                          alert.route,
                        )
                  }
                >
                  <span
                    className={`round-icon ${severity}`}
                  >
                    {alert.severity === "Crítico" ? (
                      <TriangleAlert size={22} />
                    ) : (
                      <Info size={22} />
                    )}
                  </span>

                  <span className="alert-copy">
                    <strong>{alert.title}</strong>

                    <small>{alert.detail}</small>
                  </span>

                  <span
                    className={`badge ${severity}`}
                  >
                    {alert.severity}
                  </span>
                </button>
              );
            })}

            {!priority.length && (
              <p className="empty">
                No hay alertas pendientes de reconocer.
              </p>
            )}
          </div>

          <p className="chart-caption">
            Condiciones calculadas a partir del
            registro actual
          </p>
        </Panel>
      </div>
    </>
  );
}
