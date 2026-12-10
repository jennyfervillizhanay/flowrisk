import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { useApp } from "../app/context";
import { download } from "../services/api";
import { score, level, datetime } from "../services/domain";
import { Panel, Table, Badge } from "../components/ui";
export function Reports() {
  const { state, can, refresh, notify } = useApp();
  const [project, setProject] = useState("");
  const [severity, setSeverity] = useState("");
  const [format, setFormat] = useState("pdf");
  const [busy, setBusy] = useState(false);
  const rows = state.risks.filter(
    (r) =>
      (!project || r.projectId === project) &&
      (!severity || level(score(r), state) === severity),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">REPORTING EJECUTIVO</p>
          <h1>Informes</h1>
          <p>
            Previsualiza el alcance antes de generar documentos desde los
            registros autorizados.
          </p>
        </div>
      </div>
      <div className="report-layout">
        <Panel title="Contenido y alcance">
          <div className="report-kind">
            <FileText size={30} />
            <div>
              <h3>Registro y exposición de riesgos</h3>
              <p>
                Resumen ejecutivo, clasificación residual y registro priorizado.
                Excel incluye evaluaciones, controles, acciones, dependencias e
                incidencias.
              </p>
            </div>
          </div>
          <div className="filter-bar">
            <label>
              Proyecto
              <select
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">Todos los proyectos</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nivel residual
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                <option value="">Todos los niveles</option>
                {["Bajo", "Moderado", "Alto", "Crítico"].map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <label>
              Formato
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                <option value="pdf">PDF · informe ejecutivo</option>
                <option value="xlsx">Excel · libro de trabajo</option>
                <option value="csv">CSV · registro UTF-8</option>
              </select>
            </label>
            {can("report") && (
              <button
                disabled={busy}
                className="button primary"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await download({ format, project, severity });
                    await refresh();
                    notify("Informe generado y registrado");
                  } catch (e) {
                    notify((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Download size={17} />
                {busy ? "Generando…" : "Generar informe"}
              </button>
            )}
          </div>
          <h3>Previsualización · {rows.length} riesgos</h3>
          <Table
            data={rows}
            columns={[
              { accessorKey: "code", header: "Código" },
              { accessorKey: "title", header: "Riesgo" },
              {
                accessorFn: (r) => r.project.name,
                id: "project",
                header: "Proyecto",
              },
              { accessorFn: (r) => score(r), id: "score", header: "Residual" },
              {
                accessorFn: (r) => level(score(r), state),
                id: "level",
                header: "Nivel",
                cell: ({ getValue }) => <Badge>{getValue() as string}</Badge>,
              },
            ]}
          />
        </Panel>
        <Panel title="Historial de generación">
          <div className="history-list">
            {state.reports.slice(0, 12).map((r) => (
              <article key={r.id}>
                <strong>{r.name}</strong>
                <small>
                  {r.format.toUpperCase()} · {datetime(r.createdAt)}
                </small>
                <small>{r.creator}</small>
              </article>
            ))}
            {!state.reports.length && (
              <p className="empty">Los informes generados aparecerán aquí.</p>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
