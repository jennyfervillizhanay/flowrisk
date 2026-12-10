import { useState } from "react";
import { Plus, FlaskConical } from "lucide-react";
import { useApp } from "../app/context";
import { api } from "../services/api";
import { Scenario } from "../services/types";
import { date } from "../services/domain";
import { Panel, Modal, Form, Table } from "../components/ui";
export function Scenarios() {
  const { state, can, refresh, notify, openRisk } = useApp();
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<Scenario | null>(null);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ANÁLISIS DETERMINISTA</p>
          <h1>Análisis de escenarios</h1>
          <p>
            Hipótesis reproducibles sobre elementos y dependencias, sin alterar
            los riesgos operativos.
          </p>
        </div>
        {can("scenario.write") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Nuevo escenario
          </button>
        )}
      </div>
      {!state.scenarios.length ? (
        <Panel title="Explorar una hipótesis">
          <div className="scenario-empty">
            <FlaskConical size={36} />
            <h3>¿Qué ocurriría si falla una dependencia?</h3>
            <p>
              Selecciona un elemento, formula una hipótesis y asigna una
              probabilidad e impacto ordinales. El motor recorrerá sus
              relaciones activas y comparará la exposición de los riesgos
              vinculados.
            </p>
            {can("scenario.write") && (
              <button className="button" onClick={() => setCreate(true)}>
                Crear primer escenario
              </button>
            )}
          </div>
        </Panel>
      ) : (
        <Panel title="Escenarios guardados">
          <Table
            data={state.scenarios}
            columns={[
              {
                accessorKey: "name",
                header: "Escenario",
                cell: ({ row }) => (
                  <button
                    className="row-title"
                    onClick={() => setSelected(row.original)}
                  >
                    {row.original.name}
                  </button>
                ),
              },
              { accessorKey: "hypothesis", header: "Hipótesis" },
              {
                accessorFn: (s) =>
                  state.assets.find((a) => a.id === s.assetId)?.name,
                id: "asset",
                header: "Elemento de origen",
              },
              {
                accessorFn: (s) => s.result.affected.length,
                id: "affected",
                header: "Elementos alcanzables",
              },
              { accessorKey: "creator", header: "Autor" },
              {
                accessorKey: "createdAt",
                header: "Fecha",
                cell: ({ getValue }) => date(getValue() as string),
              },
            ]}
          />
        </Panel>
      )}
      {create && (
        <Modal
          title="Nuevo escenario verificable"
          onClose={() => setCreate(false)}
          wide
        >
          <Form
            fields={[
              { name: "name", label: "Nombre del escenario" },
              {
                name: "assetId",
                label: "Elemento afectado",
                type: "select",
                options: state.assets.map((a) => ({
                  value: a.id,
                  label: a.name,
                })),
              },
              {
                name: "probability",
                label: "Probabilidad alternativa · 1 a 5",
                type: "number",
                min: 1,
                max: 5,
              },
              {
                name: "impact",
                label: "Impacto alternativo · 1 a 5",
                type: "number",
                min: 1,
                max: 5,
              },
              {
                name: "hypothesis",
                label: "Hipótesis, variables modificadas y contexto",
                type: "textarea",
              },
            ]}
            initial={{ probability: 4, impact: 5 }}
            onSubmit={async (v) => {
              const s = await api<Scenario>("scenarios", "POST", v);
              await refresh();
              setCreate(false);
              setSelected(s);
              notify("Escenario calculado y guardado");
            }}
            submit="Calcular y guardar"
          />
        </Modal>
      )}
      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(null)} wide>
          <p>{selected.hypothesis}</p>
          <div className="inline-metrics">
            <div>
              <strong>{selected.result.affected.length}</strong>
              <span>Dependencias alcanzables</span>
            </div>
            <div>
              <strong>{selected.result.risks.length}</strong>
              <span>Riesgos vinculados</span>
            </div>
            <div>
              <strong>{selected.probability * selected.impact}/25</strong>
              <span>Exposición hipotética</span>
            </div>
          </div>
          <Table
            data={selected.result.risks}
            columns={[
              {
                accessorKey: "code",
                header: "Riesgo",
                cell: ({ row }) => (
                  <button
                    className="code-link"
                    onClick={() => {
                      setSelected(null);
                      openRisk(row.original.id);
                    }}
                  >
                    {row.original.code}
                  </button>
                ),
              },
              { accessorKey: "title", header: "Título" },
              { accessorKey: "base", header: "Base residual" },
              { accessorKey: "alternative", header: "Alternativa" },
              {
                accessorFn: (r) =>
                  r.base === null ? "Sin base" : r.alternative - r.base,
                id: "delta",
                header: "Cambio ordinal",
              },
            ]}
          />
          <p className="callout">{selected.result.limitations}</p>
          <details>
            <summary>Caminos de propagación</summary>
            {selected.result.affected.map((a) => (
              <p key={a.id}>
                {a.path
                  .map(
                    (id) => state.assets.find((n) => n.id === id)?.code ?? id,
                  )
                  .join(" → ")}{" "}
                · distancia {a.distance}
              </p>
            ))}
          </details>
        </Modal>
      )}
    </>
  );
}
