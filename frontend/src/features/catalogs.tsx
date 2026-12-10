import { useState } from "react";
import { Plus, ClipboardCheck } from "lucide-react";
import { useApp } from "../app/context";
import { api } from "../services/api";
import { Control, Action, Issue } from "../services/types";
import { date, datetime, money, number } from "../services/domain";
import { Panel, Table, Badge, Modal, Form, Field } from "../components/ui";
import { opts } from "./risks";
export function Controls() {
  const { state, can, refresh, notify, openRisk } = useApp();
  const [selected, setSelected] = useState<Control | null>(null);
  const [mode, setMode] = useState("");
  const evaluated = state.controls.filter(
    (c) => c.assessments[0] && c.assessments[0].result !== "No evaluado",
  );
  const effective = evaluated.filter(
    (c) => c.assessments[0].result === "Efectivo",
  );
  const done = async () => {
    await refresh();
    setMode("");
    setSelected(null);
    notify("Control actualizado");
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CONTROL PREVENTIVO</p>
          <h1>Controles</h1>
          <p>
            Existencia, diseño, implantación y eficacia operativa diferenciados.
          </p>
        </div>
        {can("control.write") && (
          <button className="button primary" onClick={() => setMode("create")}>
            <Plus size={17} />
            Registrar control
          </button>
        )}
      </div>
      <div className="inline-metrics">
        <div>
          <strong>{state.controls.length}</strong>
          <span>Controles registrados</span>
        </div>
        <div>
          <strong>
            {evaluated.length
              ? number((effective.length / evaluated.length) * 100) + " %"
              : "Sin evaluar"}
          </strong>
          <span>
            Eficacia · {effective.length} de {evaluated.length} evaluados
          </span>
        </div>
        <div>
          <strong>
            {state.controls.length
              ? number((evaluated.length / state.controls.length) * 100) + " %"
              : "Sin datos"}
          </strong>
          <span>
            Cobertura · {evaluated.length} de {state.controls.length}
          </span>
        </div>
      </div>
      <Panel title="Catálogo de controles">
        <Table
          data={state.controls}
          columns={[
            {
              accessorKey: "code",
              header: "Código",
              cell: ({ row }) => (
                <button
                  className="code-link"
                  onClick={() => setSelected(row.original)}
                >
                  {row.original.code}
                </button>
              ),
            },
            {
              accessorKey: "name",
              header: "Control",
              cell: ({ row }) => (
                <button
                  className="row-title"
                  onClick={() => setSelected(row.original)}
                >
                  {row.original.name}
                </button>
              ),
            },
            { accessorKey: "type", header: "Tipo" },
            { accessorKey: "owner", header: "Responsable" },
            { accessorKey: "status", header: "Implantación" },
            {
              accessorFn: (c) => c.assessments[0]?.result ?? "No evaluado",
              id: "result",
              header: "Eficacia operativa",
              cell: ({ getValue }) => <Badge>{getValue() as string}</Badge>,
            },
            {
              accessorKey: "reviewAt",
              header: "Próxima evaluación",
              cell: ({ getValue }) => date(getValue() as string),
            },
          ]}
        />
      </Panel>
      {selected && (
        <Modal
          title={`${selected.code} · ${selected.name}`}
          onClose={() => setSelected(null)}
          wide
        >
          <dl className="detail-grid">
            {[
              ["Objetivo", selected.objective],
              ["Procedimiento", selected.procedure],
              ["Frecuencia", selected.frequency],
              ["Responsable", selected.owner],
              ["Implantación", selected.status],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>Riesgos vinculados</h3>
          <div className="action-row">
            {selected.risks.map((r) => (
              <button
                className="code-link"
                key={r.riskId}
                onClick={() => {
                  setSelected(null);
                  openRisk(r.riskId);
                }}
              >
                {state.risks.find((v) => v.id === r.riskId)?.code}
              </button>
            ))}
          </div>
          <h3>Historial de evaluaciones</h3>
          {selected.assessments.map((a) => (
            <article className="history-item" key={a.id}>
              <Badge>{a.result}</Badge>
              <p>
                Diseño: {a.design} · {a.criterion}
              </p>
              <p>{a.observations}</p>
              <small>Evidencia: {a.evidence}</small>
              <small>
                {a.evaluator} · {datetime(a.createdAt)}
              </small>
            </article>
          ))}
          {!selected.assessments.length && (
            <p className="muted">Sin evaluar.</p>
          )}
          {can("control.write") && (
            <button
              className="button primary"
              onClick={() => setMode("assess")}
            >
              <ClipboardCheck size={17} />
              Evaluar control
            </button>
          )}
        </Modal>
      )}
      {mode && (
        <Modal
          title={
            mode === "create" ? "Registrar control" : "Evaluación del control"
          }
          onClose={() => setMode("")}
          wide
        >
          <Form
            fields={
              mode === "create"
                ? [
                    { name: "name", label: "Nombre del control" },
                    {
                      name: "type",
                      label: "Tipo",
                      type: "select",
                      options: opts(["Preventivo", "Detectivo", "Correctivo"]),
                    },
                    { name: "owner", label: "Responsable" },
                    { name: "frequency", label: "Frecuencia" },
                    {
                      name: "reviewAt",
                      label: "Próxima evaluación",
                      type: "date",
                    },
                    {
                      name: "riskIds",
                      label: "Riesgos vinculados",
                      type: "multiselect",
                      options: state.risks.map((r) => ({
                        value: r.id,
                        label: r.code + " · " + r.title,
                      })),
                    },
                    { name: "objective", label: "Objetivo", type: "textarea" },
                    {
                      name: "procedure",
                      label: "Procedimiento",
                      type: "textarea",
                    },
                  ]
                : [
                    {
                      name: "result",
                      label: "Eficacia operativa",
                      type: "select",
                      options: opts([
                        "Efectivo",
                        "Parcialmente efectivo",
                        "Inefectivo",
                        "No evaluado",
                      ]),
                    },
                    {
                      name: "design",
                      label: "Adecuación del diseño",
                      type: "select",
                      options: opts(["Adecuado", "Inadecuado", "No evaluado"]),
                    },
                    {
                      name: "criterion",
                      label: "Criterio y muestra",
                      type: "textarea",
                    },
                    { name: "evidence", label: "Evidencia", type: "textarea" },
                    {
                      name: "observations",
                      label: "Observaciones y deficiencias",
                      type: "textarea",
                    },
                  ]
            }
            onSubmit={async (v) => {
              await api(
                mode === "create"
                  ? "controls"
                  : `controls/${selected?.id}/assessments`,
                "POST",
                v,
              );
              await done();
            }}
          />
        </Modal>
      )}
    </>
  );
}
export function Assets() {
  const { state, can, refresh, notify, openRisk } = useApp();
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState("");
  const asset = state.assets.find((a) => a.id === selected);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CONTEXTO EMPRESARIAL</p>
          <h1>Activos y servicios</h1>
          <p>
            Elementos expuestos y responsables. Catálogo registrado, sin
            telemetría en tiempo real.
          </p>
        </div>
        {can("dependency.write") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Registrar elemento
          </button>
        )}
      </div>
      <Panel title="Catálogo empresarial">
        <Table
          data={state.assets}
          columns={[
            {
              accessorKey: "code",
              header: "Código",
              cell: ({ row }) => (
                <button
                  className="code-link"
                  onClick={() => setSelected(row.original.id)}
                >
                  {row.original.code}
                </button>
              ),
            },
            {
              accessorKey: "name",
              header: "Elemento",
              cell: ({ row }) => (
                <button
                  className="row-title"
                  onClick={() => setSelected(row.original.id)}
                >
                  {row.original.name}
                </button>
              ),
            },
            { accessorKey: "type", header: "Tipo" },
            {
              accessorFn: (a) => a.project.name,
              id: "project",
              header: "Proyecto",
            },
            { accessorKey: "owner", header: "Responsable" },
            { accessorKey: "criticality", header: "Criticidad (1–5)" },
            {
              accessorFn: (a) =>
                state.risks.filter((r) => r.assetId === a.id).length,
              id: "risks",
              header: "Riesgos vinculados",
            },
            { accessorKey: "status", header: "Estado" },
          ]}
        />
      </Panel>
      {asset && (
        <Modal
          title={asset.code + " · " + asset.name}
          onClose={() => setSelected("")}
        >
          <p>{asset.description}</p>
          <dl className="detail-grid">
            <div>
              <dt>Responsable</dt>
              <dd>{asset.owner}</dd>
            </div>
            <div>
              <dt>Criticidad</dt>
              <dd>{asset.criticality}/5</dd>
            </div>
            <div>
              <dt>Tipo</dt>
              <dd>{asset.type}</dd>
            </div>
            <div>
              <dt>Proyecto</dt>
              <dd>{asset.project.name}</dd>
            </div>
          </dl>
          <h3>Riesgos asociados</h3>
          {state.risks
            .filter((r) => r.assetId === asset.id)
            .map((r) => (
              <div className="summary-row" key={r.id}>
                <button
                  className="text-button"
                  onClick={() => {
                    setSelected("");
                    openRisk(r.id);
                  }}
                >
                  {r.code} · {r.title}
                </button>
                <Badge>{r.status}</Badge>
              </div>
            ))}
        </Modal>
      )}
      {create && (
        <Modal
          title="Registrar activo o servicio"
          onClose={() => setCreate(false)}
          wide
        >
          <Form
            fields={[
              { name: "name", label: "Nombre" },
              {
                name: "type",
                label: "Tipo",
                type: "select",
                options: opts([
                  "Aplicación",
                  "Sistema",
                  "Servicio",
                  "Infraestructura",
                  "Proveedor",
                  "Integración",
                  "Entregable",
                  "Componente",
                ]),
              },
              { name: "owner", label: "Responsable" },
              {
                name: "criticality",
                label: "Criticidad",
                type: "number",
                min: 1,
                max: 5,
              },
              {
                name: "projectId",
                label: "Proyecto",
                type: "select",
                options: state.projects.map((p) => ({
                  value: p.id,
                  label: p.name,
                })),
              },
              {
                name: "description",
                label: "Descripción empresarial",
                type: "textarea",
              },
            ]}
            initial={{ criticality: 3 }}
            onSubmit={async (v) => {
              await api("assets", "POST", v);
              await refresh();
              setCreate(false);
              notify("Elemento registrado");
            }}
          />
        </Modal>
      )}
    </>
  );
}
export function Plans() {
  const { state, can, refresh, notify } = useApp();
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<Action | null>(null);
  const [approve, setApprove] = useState(false);
  const fields: Field[] = [
    {
      name: "riskId",
      label: "Riesgo",
      type: "select",
      options: state.risks.map((r) => ({
        value: r.id,
        label: r.code + " · " + r.title,
      })),
    },
    { name: "title", label: "Acción de respuesta" },
    {
      name: "strategy",
      label: "Estrategia",
      type: "select",
      options: opts(["Evitar", "Mitigar", "Transferir", "Aceptar"]),
    },
    { name: "owner", label: "Responsable" },
    { name: "dueAt", label: "Fecha límite", type: "date" },
    {
      name: "cost",
      label: "Coste estimado · EUR",
      type: "number",
      min: 0,
      required: false,
    },
    {
      name: "expectedResult",
      label: "Resultado esperado y contingencia",
      type: "textarea",
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">RESPUESTA Y MITIGACIÓN</p>
          <h1>Planes de respuesta</h1>
          <p>
            Acciones con responsable, vencimiento, evidencia y aprobación
            trazable.
          </p>
        </div>
        {can("action.write") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Nueva acción
          </button>
        )}
      </div>
      <Panel title="Acciones y aprobaciones">
        <Table
          data={state.actions}
          columns={[
            { accessorFn: (a) => a.risk.code, id: "risk", header: "Riesgo" },
            {
              accessorKey: "title",
              header: "Acción",
              cell: ({ row }) => (
                <button
                  className="row-title"
                  onClick={() => {
                    setSelected(row.original);
                    setApprove(false);
                  }}
                >
                  {row.original.title}
                </button>
              ),
            },
            { accessorKey: "owner", header: "Responsable" },
            { accessorKey: "strategy", header: "Estrategia" },
            {
              accessorKey: "status",
              header: "Estado",
              cell: ({ getValue }) => <Badge>{getValue() as string}</Badge>,
            },
            {
              accessorKey: "dueAt",
              header: "Fecha límite",
              cell: ({ row }) => (
                <span
                  className={
                    row.original.status !== "Completada" &&
                    new Date(row.original.dueAt) < new Date()
                      ? "overdue"
                      : ""
                  }
                >
                  {date(row.original.dueAt)}
                </span>
              ),
            },
            {
              accessorKey: "cost",
              header: "Coste EUR",
              cell: ({ getValue }) =>
                getValue() ? money(Number(getValue())) : "—",
            },
            {
              accessorKey: "approvedBy",
              header: "Aprobado por",
              cell: ({ getValue }) => (getValue() as string) || "Pendiente",
            },
          ]}
        />
      </Panel>
      {create && (
        <Modal
          title="Nueva acción de respuesta"
          onClose={() => setCreate(false)}
          wide
        >
          <Form
            fields={fields}
            onSubmit={async (v) => {
              await api("actions", "POST", v);
              await refresh();
              setCreate(false);
              notify("Acción registrada");
            }}
          />
        </Modal>
      )}
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <p>{selected.expectedResult}</p>
          <div className="summary-row">
            <span>
              {selected.owner} · {date(selected.dueAt)}
            </span>
            <Badge>{selected.status}</Badge>
          </div>
          <p className="muted">
            Aprobador: {selected.approvedBy ?? "Pendiente"}. Completar una
            acción no cierra el riesgo.
          </p>
          {can("risk.approve") && !selected.approvedBy && (
            <button className="button" onClick={() => setApprove(true)}>
              Aprobar respuesta
            </button>
          )}
          {approve ? (
            <Form
              fields={[
                {
                  name: "justification",
                  label: "Justificación de la aprobación",
                  type: "textarea",
                },
              ]}
              onSubmit={async (v) => {
                await api(`actions/${selected.id}/approve`, "POST", v);
                await refresh();
                setSelected(null);
                notify("Respuesta aprobada");
              }}
              submit="Confirmar aprobación"
            />
          ) : (
            can("action.write") && (
              <Form
                fields={[
                  {
                    name: "status",
                    label: "Estado",
                    type: "select",
                    options: opts(["Pendiente", "En curso", "Completada"]),
                  },
                  {
                    name: "evidence",
                    label: "Evidencia y progreso",
                    type: "textarea",
                  },
                ]}
                initial={{
                  status: selected.status,
                  evidence: selected.evidence,
                }}
                onSubmit={async (v) => {
                  await api(`actions/${selected.id}`, "PATCH", v);
                  await refresh();
                  setSelected(null);
                  notify("Acción actualizada");
                }}
              />
            )
          )}
        </Modal>
      )}
    </>
  );
}
export function Issues() {
  const { state, can, refresh, notify, openRisk } = useApp();
  const [selected, setSelected] = useState<Issue | null>(null);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVENTOS MATERIALIZADOS</p>
          <h1>Incidencias</h1>
          <p>
            Impactos confirmados y resolución. Registra una materialización
            desde la ficha del riesgo.
          </p>
        </div>
      </div>
      <Panel title="Registro de incidencias">
        <Table
          data={state.issues}
          columns={[
            {
              accessorFn: (i) => i.risk.code,
              id: "risk",
              header: "Riesgo de origen",
              cell: ({ row }) => (
                <button
                  className="code-link"
                  onClick={() => openRisk(row.original.riskId)}
                >
                  {row.original.risk.code}
                </button>
              ),
            },
            {
              accessorKey: "title",
              header: "Incidencia",
              cell: ({ row }) => (
                <button
                  className="row-title"
                  onClick={() => setSelected(row.original)}
                >
                  {row.original.title}
                </button>
              ),
            },
            { accessorKey: "owner", header: "Responsable" },
            {
              accessorKey: "severity",
              header: "Severidad",
              cell: ({ getValue }) => <Badge>{getValue() as string}</Badge>,
            },
            { accessorKey: "status", header: "Estado" },
            {
              accessorKey: "dueAt",
              header: "Fecha objetivo",
              cell: ({ getValue }) => date(getValue() as string),
            },
          ]}
        />
      </Panel>
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <h3>Impacto confirmado</h3>
          <p>{selected.confirmedImpact}</p>
          <p className="muted">
            Apertura: {datetime(selected.createdAt)} · {selected.owner}
          </p>
          {can("issue.write") ? (
            <Form
              fields={[
                {
                  name: "status",
                  label: "Estado",
                  type: "select",
                  options: opts(["Abierta", "En resolución", "Cerrada"]),
                },
                {
                  name: "resolution",
                  label: "Resolución y acciones correctivas",
                  type: "textarea",
                },
              ]}
              initial={{
                status: selected.status,
                resolution: selected.resolution,
              }}
              onSubmit={async (v) => {
                await api(`issues/${selected.id}`, "PATCH", v);
                await refresh();
                setSelected(null);
                notify("Incidencia actualizada");
              }}
            />
          ) : (
            <p>{selected.resolution}</p>
          )}
        </Modal>
      )}
    </>
  );
}
export function Decisions() {
  const { state, can, refresh, notify } = useApp();
  const [create, setCreate] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">GOBERNANZA</p>
          <h1>Revisiones y decisiones</h1>
          <p>
            Justificaciones, participantes y próxima revisión de cada riesgo.
          </p>
        </div>
        {can("risk.approve") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Registrar revisión
          </button>
        )}
      </div>
      <Panel title="Registro de decisiones">
        <Table
          data={state.decisions}
          columns={[
            { accessorFn: (d) => d.risk.code, id: "risk", header: "Riesgo" },
            { accessorKey: "type", header: "Decisión" },
            { accessorKey: "justification", header: "Justificación" },
            { accessorKey: "actor", header: "Responsable" },
            { accessorKey: "participants", header: "Participantes" },
            {
              accessorKey: "createdAt",
              header: "Fecha",
              cell: ({ getValue }) => date(getValue() as string),
            },
            {
              accessorKey: "nextReview",
              header: "Próxima revisión",
              cell: ({ getValue }) => date(getValue() as string),
            },
          ]}
        />
      </Panel>
      {create && (
        <Modal
          title="Registrar revisión y decisión"
          onClose={() => setCreate(false)}
          wide
        >
          <Form
            fields={[
              {
                name: "riskId",
                label: "Riesgo revisado",
                type: "select",
                options: state.risks.map((r) => ({
                  value: r.id,
                  label: r.code + " · " + r.title,
                })),
              },
              {
                name: "type",
                label: "Decisión",
                type: "select",
                options: opts([
                  "Revisión periódica",
                  "Revisión de cierre",
                  "Escalado",
                  "Tratamiento",
                ]),
              },
              { name: "participants", label: "Participantes" },
              { name: "nextReview", label: "Próxima revisión", type: "date" },
              {
                name: "justification",
                label: "Justificación y acciones pendientes",
                type: "textarea",
              },
            ]}
            onSubmit={async (v) => {
              await api("decisions", "POST", v);
              await refresh();
              setCreate(false);
              notify("Revisión registrada");
            }}
          />
        </Modal>
      )}
    </>
  );
}
