import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, SlidersHorizontal, Pencil, ClipboardCheck } from "lucide-react";
import { useApp } from "../app/context";
import { Risk, User } from "../services/types";
import {
  active,
  score,
  level,
  latest,
  date,
  datetime,
} from "../services/domain";
import { api } from "../services/api";
import { Badge, Modal, Form, Field, Panel, Table } from "../components/ui";
export const opts = (values: string[]) =>
  values.map((value) => ({ value, label: value }));
export const riskFields = (
  projects: { id: string; name: string }[],
  assets: { id: string; name: string }[],
  categories: string[],
): Field[] => [
  { name: "title", label: "Título del riesgo" },
  {
    name: "category",
    label: "Categoría",
    type: "select",
    options: opts(categories),
  },
  {
    name: "projectId",
    label: "Proyecto",
    type: "select",
    options: projects.map((p) => ({ value: p.id, label: p.name })),
  },
  {
    name: "assetId",
    label: "Activo o servicio",
    type: "select",
    options: [
      { value: "", label: "Sin activo asociado" },
      ...assets.map((a) => ({ value: a.id, label: a.name })),
    ],
    required: false,
  },
  { name: "owner", label: "Responsable" },
  { name: "reviewAt", label: "Próxima revisión", type: "date" },
  {
    name: "strategy",
    label: "Estrategia",
    type: "select",
    options: opts(["Evitar", "Mitigar", "Transferir", "Aceptar"]),
  },
  { name: "cause", label: "Causa", type: "textarea" },
  { name: "event", label: "Evento potencial", type: "textarea" },
  { name: "consequence", label: "Consecuencia", type: "textarea" },
];
export function Risks() {
  const { state, openRisk, refresh, notify, can, user, setUser } = useApp();
  const [params, setParams] = useSearchParams();
  const [create, setCreate] = useState(false);
  const [filters, setFilters] = useState(false);
  const project = params.get("project") ?? "",
    category = params.get("category") ?? "",
    severity = params.get("severity") ?? "",
    status = params.get("status") ?? "";
  const cell = params.has("p");
  const kind = params.get("kind") ?? "residual";
  const data = state.risks.filter(
    (r) =>
      (!project || r.projectId === project) &&
      (!category || r.category === category) &&
      (!severity || level(score(r), state) === severity) &&
      (!status || r.status === status) &&
      (!cell ||
        (active(r) &&
          latest(r, kind)?.probability === Number(params.get("p")) &&
          latest(r, kind)?.impact === Number(params.get("i")))),
  );
  const columns: ColumnDef<Risk, unknown>[] = [
    {
      accessorKey: "code",
      header: "Código",
      enableHiding: false,
      cell: ({ row }) => (
        <button className="code-link" onClick={() => openRisk(row.original.id)}>
          {row.original.code}
        </button>
      ),
    },
    {
      accessorKey: "title",
      header: "Riesgo",
      enableHiding: false,
      cell: ({ row }) => (
        <button className="row-title" onClick={() => openRisk(row.original.id)}>
          {row.original.title}
        </button>
      ),
    },
    { accessorFn: (r) => r.project.name, id: "project", header: "Proyecto" },
    { accessorKey: "owner", header: "Responsable" },
    {
      accessorKey: "status",
      header: "Estado",
      cell: ({ getValue }) => <Badge>{getValue() as string}</Badge>,
    },
    {
      accessorFn: (r) => score(r),
      id: "residual",
      header: "Residual",
      cell: ({ row }) => (
        <span className="score-cell">
          <strong>{score(row.original) ?? "—"}</strong>
          <Badge>{level(score(row.original), state)}</Badge>
        </span>
      ),
    },
    {
      accessorFn: (r) => score(r, "inherent"),
      id: "inherent",
      header: "Inherente",
    },
    {
      accessorKey: "reviewAt",
      header: "Próxima revisión",
      cell: ({ getValue }) => date(getValue() as string),
    },
  ];
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">IDENTIFICAR Y PRIORIZAR</p>
          <h1>Registro de riesgos</h1>
          <p>
            Causa, evento y consecuencia. Una exposición justificable para cada
            riesgo.
          </p>
        </div>
        {can("risk.write") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Registrar riesgo
          </button>
        )}
      </div>
      <Panel
        title="Registro empresarial"
        tools={
          <button
            className="button subtle"
            onClick={() => setFilters(!filters)}
          >
            <SlidersHorizontal size={16} />
            Filtros
          </button>
        }
      >
        {(filters || params.size > 0) && (
          <div className="filter-bar">
            {[
              {
                name: "Proyecto",
                key: "project",
                value: project,
                options: state.projects.map((p) => ({
                  value: p.id,
                  label: p.name,
                })),
              },
              {
                name: "Categoría",
                key: "category",
                value: category,
                options: opts(state.workspace.config.categories),
              },
              {
                name: "Severidad",
                key: "severity",
                value: severity,
                options: opts([
                  "Bajo",
                  "Moderado",
                  "Alto",
                  "Crítico",
                  "Sin evaluar",
                ]),
              },
              {
                name: "Estado",
                key: "status",
                value: status,
                options: opts([...new Set(state.risks.map((r) => r.status))]),
              },
            ].map((f) => (
              <label key={f.key}>
                {f.name}
                <select
                  value={f.value}
                  onChange={(e) => filter(f.key, e.target.value)}
                >
                  <option value="">Todos</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {cell && (
              <span className="badge moderate">
                P{params.get("p")} × I{params.get("i")} · {kind}
              </span>
            )}
            <button className="text-button" onClick={() => setParams({})}>
              Restablecer
            </button>
            <button
              className="text-button"
              onClick={async () => {
                const u = await api<User>("preferences", "PATCH", {
                  savedView: { riskFilters: params.toString() },
                });
                setUser(u);
                notify("Vista guardada");
              }}
            >
              Guardar vista
            </button>
            {user.preferences.savedView?.riskFilters !== undefined && (
              <button
                className="text-button"
                onClick={() =>
                  setParams(
                    String(user.preferences.savedView?.riskFilters ?? ""),
                  )
                }
              >
                Recuperar vista
              </button>
            )}
          </div>
        )}
        <Table data={data} columns={columns} />
      </Panel>
      {create && (
        <Modal title="Registrar riesgo" onClose={() => setCreate(false)} wide>
          <Form
            fields={riskFields(
              state.projects,
              state.assets,
              state.workspace.config.categories,
            )}
            onSubmit={async (v) => {
              await api("risks", "POST", { ...v, assetId: v.assetId || null });
              await refresh();
              setCreate(false);
              notify("Riesgo registrado. Ya puedes evaluarlo.");
            }}
            submit="Registrar riesgo"
          />
        </Modal>
      )}
    </>
  );
}
export function RiskDetail({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { state, can, refresh, notify } = useApp();
  const risk = state.risks.find((r) => r.id === id);
  const [mode, setMode] = useState("");
  const [tab, setTab] = useState("Resumen");
  if (!risk) return null;
  const actions = state.actions.filter((a) => a.riskId === id);
  const linkedControls = state.controls.filter((c) =>
    c.risks.some((r) => r.riskId === id),
  );
  const done = async () => {
    await refresh();
    setMode("");
    notify("Cambio guardado con trazabilidad");
  };
  const field: Field[] = [
    {
      name: "kind",
      label: "Tipo de evaluación",
      type: "select",
      options: [
        { value: "inherent", label: "Inherente" },
        { value: "residual", label: "Residual" },
        { value: "target", label: "Objetivo" },
      ],
    },
    {
      name: "probability",
      label: "Probabilidad · 1 a 5",
      type: "number",
      min: 1,
      max: 5,
    },
    {
      name: "impact",
      label: "Impacto · 1 a 5",
      type: "number",
      min: 1,
      max: 5,
    },
    {
      name: "controls",
      label: "Controles considerados",
      type: "multiselect",
      options: linkedControls.map((c) => ({
        value: c.id,
        label: c.code + " · " + c.name,
      })),
      required: false,
    },
    {
      name: "justification",
      label: "Justificación de la evaluación",
      type: "textarea",
    },
    { name: "evidence", label: "Referencia de evidencia", type: "textarea" },
  ];
  const transition: Record<string, string[]> = {
    Identificado: ["En evaluación", "Archivado"],
    "En evaluación": ["Evaluado", "Archivado"],
    Evaluado: ["En tratamiento", "En seguimiento", "Aceptado", "Materializado", "Archivado"],
    "En tratamiento": ["En seguimiento", "Aceptado"],
    "En seguimiento": [
      "En evaluación",
      "En tratamiento",
      "Aceptado",
      "Cerrado",
    ],
    Aceptado: ["En evaluación", "Cerrado"],
    Materializado: ["Cerrado"],
    Cerrado: ["Archivado", "En evaluación"],
    Archivado: ["En evaluación"],
  };
  return (
    <Modal title={`${risk.code} · Detalle del riesgo`} onClose={onClose} wide>
      <div className="detail-top">
        <h3>{risk.title}</h3>
        <Badge>{risk.status}</Badge>
      </div>
      <div className="assessment-cards">
        {[
          ["inherent", "Inherente"],
          ["residual", "Residual"],
          ["target", "Objetivo"],
        ].map(([kind, label]) => (
          <div key={kind}>
            <span>{label}</span>
            <strong>
              {score(risk, kind) ?? "—"}
              <small> / 25</small>
            </strong>
            <Badge>{level(score(risk, kind), state)}</Badge>
          </div>
        ))}
      </div>
      <div className="tabs">
        {["Resumen", "Evaluaciones", "Controles y respuesta"].map((t) => (
          <button
            key={t}
            className={t === tab ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Resumen" && (
        <>
          <dl className="detail-grid">
            {[
              ["Causa", risk.cause],
              ["Evento potencial", risk.event],
              ["Consecuencia", risk.consequence],
              ["Proyecto", risk.project.name],
              ["Activo o servicio", risk.asset?.name ?? "Sin asociar"],
              ["Responsable", risk.owner],
              ["Categoría", risk.category],
              ["Próxima revisión", date(risk.reviewAt)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="action-row">
            {can("risk.write") && (
              <>
                <button className="button" onClick={() => setMode("edit")}>
                  <Pencil size={16} />
                  Editar
                </button>
                <button className="button" onClick={() => setMode("status")}>
                  Cambiar estado
                </button>
              </>
            )}
            {can("risk.assess") && (
              <button
                className="button primary"
                onClick={() => setMode("assess")}
              >
                <ClipboardCheck size={16} />
                Evaluar
              </button>
            )}
            {can("issue.write") &&
              [
                "Evaluado",
                "En tratamiento",
                "En seguimiento",
                "Aceptado",
              ].includes(risk.status) && (
                <button
                  className="button danger"
                  onClick={() => setMode("issue")}
                >
                  Materializar como incidencia
                </button>
              )}
          </div>
        </>
      )}
      {tab === "Evaluaciones" && (
        <div className="history-list">
          {risk.assessments.map((a) => (
            <article key={a.id}>
              <div>
                <strong>
                  {
                    {
                      inherent: "Inherente",
                      residual: "Residual",
                      target: "Objetivo",
                    }[a.kind]
                  }{" "}
                  · {a.probability} × {a.impact} = {a.probability * a.impact}
                </strong>
                <small>
                  {datetime(a.createdAt)} · {a.evaluator}
                </small>
              </div>
              <p>{a.justification}</p>
              <small>Evidencia: {a.evidence}</small>
              {a.controls.length > 0 && (
                <small>
                  Controles:{" "}
                  {a.controls
                    .map(
                      (id) =>
                        state.controls.find((c) => c.id === id)?.code ?? id,
                    )
                    .join(", ")}
                </small>
              )}
            </article>
          ))}
        </div>
      )}
      {tab === "Controles y respuesta" && (
        <>
          <h3>Controles vinculados</h3>
          {linkedControls.map((c) => (
            <div className="summary-row" key={c.id}>
              <span>
                {c.code} · {c.name}
              </span>
              <Badge>{c.assessments[0]?.result ?? "No evaluado"}</Badge>
            </div>
          ))}
          {!linkedControls.length && (
            <p className="muted">Sin controles vinculados.</p>
          )}
          <h3>Acciones de respuesta</h3>
          {actions.map((a) => (
            <div className="summary-row" key={a.id}>
              <span>
                {a.title}
                <small>
                  {a.owner} · {date(a.dueAt)}
                </small>
              </span>
              <Badge>{a.status}</Badge>
            </div>
          ))}
          {!actions.length && (
            <p className="muted">Sin acciones registradas.</p>
          )}
        </>
      )}
      {mode && (
        <Modal
          title={
            {
              edit: "Editar riesgo",
              assess: "Registrar evaluación",
              status: "Transición de estado",
              issue: "Confirmar materialización",
            }[mode] ?? ""
          }
          onClose={() => setMode("")}
          wide
        >
          {mode === "edit" && (
            <Form
              fields={riskFields(
                state.projects,
                state.assets,
                state.workspace.config.categories,
              )}
              initial={{ ...risk, reviewAt: risk.reviewAt.slice(0, 10) }}
              onSubmit={async (v) => {
                await api(`risks/${id}`, "PATCH", {
                  ...v,
                  assetId: v.assetId || null,
                  version: risk.version,
                });
                await done();
              }}
            />
          )}
          {mode === "assess" && (
            <Form
              fields={field}
              initial={{
                kind: "residual",
                probability: latest(risk)?.probability ?? 3,
                impact: latest(risk)?.impact ?? 3,
              }}
              onSubmit={async (v) => {
                await api(`risks/${id}/assessments`, "POST", v);
                await done();
              }}
              submit="Guardar evaluación"
            />
          )}
          {mode === "status" && (
            <Form
              fields={[
                {
                  name: "status",
                  label: "Nuevo estado",
                  type: "select",
                  options: opts(transition[risk.status] ?? []),
                },
                {
                  name: "justification",
                  label: "Justificación de la decisión",
                  type: "textarea",
                },
              ]}
              onSubmit={async (v) => {
                await api(`risks/${id}/transition`, "POST", v);
                await done();
              }}
              submit="Confirmar transición"
            />
          )}
          {mode === "issue" && (
            <>
              <p>
                El riesgo pasará a Materializado y se conservará su historial.
                Registra el impacto que ya se ha confirmado.
              </p>
              <Form
                fields={[
                  {
                    name: "confirmedImpact",
                    label: "Impacto confirmado",
                    type: "textarea",
                  },
                  { name: "owner", label: "Responsable de resolución" },
                  { name: "dueAt", label: "Fecha objetivo", type: "date" },
                ]}
                initial={{ owner: risk.owner }}
                onSubmit={async (v) => {
                  await api(`risks/${id}/materialize`, "POST", v);
                  await done();
                }}
                submit="Confirmar y crear incidencia"
              />
            </>
          )}
        </Modal>
      )}
    </Modal>
  );
}
export function Assessments() {
  const { state, openRisk } = useApp();
  const rows = state.risks.flatMap((r) =>
    r.assessments.map((a) => ({ ...a, risk: r })),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">METODOLOGÍA Y EVIDENCIA</p>
          <h1>Evaluaciones</h1>
          <p>
            Historial de exposición inherente, residual y objetivo. Selecciona
            un riesgo para evaluarlo.
          </p>
        </div>
      </div>
      <Panel title="Registro de evaluaciones">
        <Table
          data={rows}
          columns={[
            {
              accessorFn: (r) => r.risk.code,
              id: "risk",
              header: "Riesgo",
              cell: ({ row }) => (
                <button
                  className="code-link"
                  onClick={() => openRisk(row.original.risk.id)}
                >
                  {row.original.risk.code}
                </button>
              ),
            },
            {
              accessorFn: (r) =>
                ({
                  inherent: "Inherente",
                  residual: "Residual",
                  target: "Objetivo",
                })[r.kind],
              id: "kind",
              header: "Tipo",
            },
            { accessorKey: "probability", header: "Probabilidad" },
            { accessorKey: "impact", header: "Impacto" },
            {
              accessorFn: (r) => r.probability * r.impact,
              id: "score",
              header: "Exposición",
            },
            { accessorKey: "evaluator", header: "Evaluador" },
            {
              accessorKey: "createdAt",
              header: "Fecha",
              cell: ({ getValue }) => datetime(getValue() as string),
            },
            { accessorKey: "justification", header: "Justificación" },
          ]}
        />
      </Panel>
    </>
  );
}
