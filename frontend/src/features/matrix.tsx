import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../app/context";
import { active, latest, level, tone } from "../services/domain";
import { Panel, Help } from "../components/ui";
export function Matrix({ compact = false }: { compact?: boolean }) {
  const { state } = useApp();
  const navigate = useNavigate();
  const [kind, setKind] = useState("residual");
  const [p, setP] = useState(4);
  const [i, setI] = useState(5);
  const [tabular, setTabular] = useState(false);
  const risks = state.risks.filter(active);
  const count = (p: number, i: number) =>
    risks.filter((r) => {
      const a = latest(r, kind);
      return a?.probability === p && a.impact === i;
    }).length;
  const t = state.workspace.config.thresholds;
  return (
    <Panel
      title="Matriz de riesgos"
      className={compact ? "matrix-panel compact-matrix" : "matrix-panel"}
      tools={
        compact ? (
          <Help text="25 combinaciones. Probabilidad × impacto. Selecciona una celda para consultar sus riesgos." />
        ) : (
          <select
            aria-label="Tipo de exposición"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="inherent">Inherente</option>
            <option value="residual">Residual</option>
            <option value="target">Objetivo</option>
          </select>
        )
      }
    >
      <div className="matrix-wrap">
        <span className="vertical-label">Probabilidad</span>
        <div className="matrix">
          <div className="matrix-cells">
            {[5, 4, 3, 2, 1].map((prob) => (
              <div className="matrix-row" key={prob}>
                <span className="axis">{prob}</span>
                {[1, 2, 3, 4, 5].map((impact) => (
                  <button
                    key={impact}
                    className={`matrix-cell ${tone(level(prob * impact, state))} ${count(prob, impact) ? "has-risks" : ""}`}
                    aria-label={`Probabilidad ${prob}, impacto ${impact}, ${level(prob * impact, state)}, ${count(prob, impact)} riesgos`}
                    onClick={() =>
                      navigate(`/riesgos?p=${prob}&i=${impact}&kind=${kind}`)
                    }
                  >
                    {count(prob, impact) || (
                      <span className="cell-dash">·</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="matrix-axis">
            <span />
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <span className="horizontal-label">Impacto</span>
        </div>
      </div>
      {risks.some((r) => !latest(r, kind)) && (
        <p className="chart-caption">
          {risks.filter((r) => !latest(r, kind)).length} riesgos activos sin
          evaluación de este tipo.
        </p>
      )}
      {!compact && (
        <>
          <div className="legend">
            {[
              ["Bajo", `1–${t.low}`],
              ["Moderado", `${t.low + 1}–${t.moderate}`],
              ["Alto", `${t.moderate + 1}–${t.high}`],
              ["Crítico", `${t.high + 1}–25`],
            ].map(([l, range]) => (
              <span key={l}>
                <i className={`dot ${tone(l)}`} />
                {l} <small>{range}</small>
              </span>
            ))}
          </div>
          <button className="text-button" onClick={() => setTabular(!tabular)}>
            {tabular ? "Ocultar" : "Mostrar"} alternativa tabular
          </button>
          {tabular && (
            <div className="table-scroll">
              <table>
                <caption>Riesgos activos por probabilidad e impacto</caption>
                <thead>
                  <tr>
                    <th>Probabilidad</th>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <th key={n}>Impacto {n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[5, 4, 3, 2, 1].map((p) => (
                    <tr key={p}>
                      <th>{p}</th>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <td key={i}>
                          {count(p, i)} · {level(p * i, state)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="calculator">
            <h3>Evaluación cualitativa</h3>
            <label>
              Probabilidad <strong>{p}/5</strong>
              <input
                aria-label="Probabilidad"
                type="range"
                min="1"
                max="5"
                value={p}
                onChange={(e) => setP(Number(e.target.value))}
              />
              <small>
                Muy baja <span>Muy alta</span>
              </small>
            </label>
            <label>
              Impacto <strong>{i}/5</strong>
              <input
                aria-label="Impacto"
                type="range"
                min="1"
                max="5"
                value={i}
                onChange={(e) => setI(Number(e.target.value))}
              />
              <small>
                Insignificante <span>Crítico</span>
              </small>
            </label>
            <div className="calculated">
              <span>Exposición calculada</span>
              <strong>
                {p * i}
                <small> / 25</small>
              </strong>
              <span className={`badge ${tone(level(p * i, state))}`}>
                {level(p * i, state)}
              </span>
              <p>
                Probabilidad ({p}) × Impacto ({i}) = {p * i}
              </p>
            </div>
            <p className="muted">
              Escala ordinal de priorización. Este cálculo exploratorio no
              guarda una evaluación.
            </p>
          </div>
        </>
      )}
    </Panel>
  );
}
