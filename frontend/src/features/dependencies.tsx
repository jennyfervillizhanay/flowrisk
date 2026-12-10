import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Node,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Search, GitBranch } from "lucide-react";
import { useApp } from "../app/context";
import { api } from "../services/api";
import { Propagation, Dependency } from "../services/types";
import { Panel, Modal, Form, Table } from "../components/ui";
import { opts } from "./risks";
export function Dependencies() {
  const { state, can, refresh, notify, openRisk } = useApp();
  const [selected, setSelected] = useState(state.assets[0]?.id ?? "");
  const [edge, setEdge] = useState<Dependency | null>(null);
  const [create, setCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("Mapa");
  const asset = state.assets.find((a) => a.id === selected);
  const analysis = useQuery({
    queryKey: ["propagation", selected, state.dependencies],
    queryFn: () => api<Propagation>(`dependencies/${selected}/analysis`),
    enabled: !!selected,
  });
  const affectedIds = new Set(analysis.data?.affected.map((a) => a.id));
  const baseNodes = useMemo<Node[]>(
    () =>
      state.assets
        .filter((a) => a.name.toLowerCase().includes(search.toLowerCase()))
        .map((a) => ({
          id: a.id,
          position: { x: a.x, y: a.y },
          data: {
            label: (
              <div className="graph-node">
                <span>
                  {a.code} · {a.type}
                </span>
                <strong>{a.name}</strong>
                <small>Criticidad {a.criticality}/5</small>
              </div>
            ),
          },
          className:
            a.id === selected
              ? "node-selected"
              : affectedIds.has(a.id)
                ? "node-affected"
                : "",
          style: { width: 230 },
        })),
    [state.assets, search, selected, analysis.data],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(baseNodes);
  useEffect(() => {
    setNodes((previous) =>
      baseNodes.map((node) => {
        const current = previous.find((n) => n.id === node.id);
        return {
          ...current,
          ...node,
          position: current?.position ?? node.position,
          measured: current?.measured,
        };
      }),
    );
  }, [baseNodes, setNodes]);
  const visibleIds = new Set(nodes.map((n) => n.id));
  const edges = state.dependencies
    .filter((e) => visibleIds.has(e.sourceId) && visibleIds.has(e.targetId))
    .map((e) => ({
      id: e.id,
      source: e.sourceId,
      target: e.targetId,
      label: e.type,
      style: {
        stroke: e.status === "Activa" ? "var(--violet)" : "var(--mineral)",
        strokeWidth: 1.6,
        strokeDasharray: e.status === "Activa" ? undefined : "5 5",
      },
      markerEnd: { type: MarkerType.ArrowClosed, color: "var(--violet)" },
      labelStyle: { fill: "var(--text)", fontSize: 11 },
      labelBgStyle: { fill: "var(--surface)" },
    }));
  const close = async () => {
    await refresh();
    setCreate(false);
    setEdge(null);
    notify("Dependencia guardada");
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">INTELIGENCIA DE DEPENDENCIAS</p>
          <h1>Mapa de dependencias</h1>
          <p>
            A → B significa que B depende de A. Cada nodo y relación procede del
            catálogo.
          </p>
        </div>
        {can("dependency.write") && (
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Nueva dependencia
          </button>
        )}
      </div>
      <div className="graph-toolbar">
        <div className="segmented">
          {["Mapa", "Relaciones"].map((t) => (
            <button
              key={t}
              className={tab === t ? "selected" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label="Buscar elemento del grafo"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar elemento…"
          />
        </label>
      </div>
      {tab === "Mapa" ? (
        <div className="graph-layout">
          <div
            className="graph-canvas"
            aria-label="Grafo de dependencias. Alternativa en la pestaña Relaciones."
          >
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              ariaLabelConfig={{
                "controls.ariaLabel": "Controles del mapa",
                "controls.zoomIn.ariaLabel": "Acercar",
                "controls.zoomOut.ariaLabel": "Alejar",
                "controls.fitView.ariaLabel": "Ajustar al mapa",
                "controls.interactive.ariaLabel": "Alternar interacción",
                "minimap.ariaLabel": "Minimapa de dependencias",
                "handle.ariaLabel": "Punto de conexión",
                "node.a11yDescription.default":
                  "Pulsa Intro o Espacio para seleccionar el elemento; utiliza las flechas para desplazarlo y Escape para cancelar.",
                "node.a11yDescription.keyboardDisabled":
                  "Pulsa Intro o Espacio para seleccionar el elemento.",
                "edge.a11yDescription.default":
                  "Pulsa Intro o Espacio para seleccionar la relación.",
                "node.a11yDescription.ariaLiveMessage": ({ x, y }) =>
                  `Elemento desplazado a ${Math.round(x)}, ${Math.round(y)}.`,
              }}
              minZoom={0.12}
              maxZoom={2}
              nodesDraggable={can("dependency.write")}
              onNodesChange={onNodesChange}
              onNodeClick={(_, node) => setSelected(node.id)}
              onEdgeClick={(_, e) =>
                setEdge(state.dependencies.find((d) => d.id === e.id) ?? null)
              }
              onNodeDragStop={async (_, node) => {
                try {
                  await api(
                    `assets/${node.id}/position`,
                    "PATCH",
                    node.position,
                  );
                  await refresh();
                } catch (e) {
                  notify((e as Error).message);
                }
              }}
              colorMode={
                document.documentElement.dataset.theme === "light"
                  ? "light"
                  : "dark"
              }
            >
              <Background color="var(--border)" gap={24} />
              <Controls showInteractive={false} />
              <MiniMap
                nodeColor={(n) => (n.id === selected ? "var(--lime)" : "var(--violet)")}
                maskColor="rgba(17,20,26,.4)"
                pannable
                zoomable
              />
            </ReactFlow>
          </div>
          <Panel title="Inspector de propagación" className="graph-inspector">
            <label>
              Elemento de origen
              <select
                aria-label="Elemento de origen"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {state.assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.name}
                  </option>
                ))}
              </select>
            </label>
            {asset && (
              <>
                <h3>{asset.name}</h3>
                <p className="muted">
                  {asset.owner} · Criticidad {asset.criticality}/5
                </p>
              </>
            )}
            {analysis.isLoading && <p>Cargando análisis…</p>}
            {analysis.error && (
              <p role="alert" className="error">
                {analysis.error.message}
              </p>
            )}
            {analysis.data && (
              <>
                <div className="propagation-count">
                  <GitBranch size={21} />
                  <strong>{analysis.data.affected.length}</strong>
                  <span>elementos potencialmente afectados</span>
                </div>
                <p className="muted">
                  Se conserva el camino mínimo por nodo. Las relaciones
                  recíprocas técnicas son posibles; los ciclos temporales se
                  rechazan.
                </p>
                <div className="path-list">
                  {analysis.data.affected.map((a) => (
                    <button key={a.id} onClick={() => setSelected(a.id)}>
                      <strong>
                        {state.assets.find((n) => n.id === a.id)?.name}
                      </strong>
                      <small>
                        Distancia {a.distance} ·{" "}
                        {a.path
                          .map(
                            (id) => state.assets.find((n) => n.id === id)?.code,
                          )
                          .join(" → ")}
                      </small>
                    </button>
                  ))}
                </div>
                <p className="muted">
                  Ciclos detectados en el grafo: {analysis.data.cycles.length}
                </p>
                {analysis.data.cycles.map((c, i) => (
                  <small key={i}>
                    {c
                      .map((id) => state.assets.find((n) => n.id === id)?.code)
                      .join(" → ")}
                  </small>
                ))}
                <h3>Riesgos vinculados al origen</h3>
                {state.risks
                  .filter((r) => r.assetId === selected)
                  .map((r) => (
                    <button
                      className="text-button"
                      key={r.id}
                      onClick={() => openRisk(r.id)}
                    >
                      {r.code} · {r.title}
                    </button>
                  ))}
              </>
            )}
          </Panel>
        </div>
      ) : (
        <Panel title="Relaciones persistidas">
          <Table
            data={state.dependencies}
            columns={[
              {
                accessorFn: (e) =>
                  state.assets.find((a) => a.id === e.sourceId)?.name,
                id: "source",
                header: "Origen",
              },
              {
                accessorFn: (e) =>
                  state.assets.find((a) => a.id === e.targetId)?.name,
                id: "target",
                header: "Destino",
              },
              { accessorKey: "type", header: "Tipo" },
              {
                accessorKey: "description",
                header: "Descripción",
                cell: ({ row }) => (
                  <button
                    className="row-title"
                    onClick={() => setEdge(row.original)}
                  >
                    {row.original.description}
                  </button>
                ),
              },
              { accessorKey: "criticality", header: "Criticidad" },
              { accessorKey: "owner", header: "Responsable" },
              { accessorKey: "status", header: "Estado" },
            ]}
          />
        </Panel>
      )}
      {create && (
        <Modal
          title="Nueva relación de dependencia"
          onClose={() => setCreate(false)}
          wide
        >
          <p className="muted">
            El destino depende del origen. Una dependencia temporal no puede
            crear un ciclo de planificación.
          </p>
          <Form
            fields={[
              {
                name: "sourceId",
                label: "Origen · elemento del que se depende",
                type: "select",
                options: state.assets.map((a) => ({
                  value: a.id,
                  label: a.name,
                })),
              },
              {
                name: "targetId",
                label: "Destino · elemento dependiente",
                type: "select",
                options: state.assets.map((a) => ({
                  value: a.id,
                  label: a.name,
                })),
              },
              {
                name: "type",
                label: "Tipo",
                type: "select",
                options: opts([
                  "Técnica",
                  "Operativa",
                  "Temporal",
                  "Contractual",
                  "Financiera",
                  "De recursos",
                ]),
              },
              {
                name: "criticality",
                label: "Criticidad · 1 a 5",
                type: "number",
                min: 1,
                max: 5,
              },
              { name: "owner", label: "Responsable" },
              {
                name: "description",
                label: "Descripción de la relación",
                type: "textarea",
              },
            ]}
            initial={{ sourceId: selected, criticality: 3 }}
            onSubmit={async (v) => {
              await api("dependencies", "POST", v);
              await close();
            }}
          />
        </Modal>
      )}
      {edge && (
        <Modal title="Inspeccionar dependencia" onClose={() => setEdge(null)}>
          <h3>
            {state.assets.find((a) => a.id === edge.sourceId)?.name} →{" "}
            {state.assets.find((a) => a.id === edge.targetId)?.name}
          </h3>
          <p>
            {edge.type} · {edge.owner}
          </p>
          {can("dependency.write") ? (
            <Form
              fields={[
                {
                  name: "status",
                  label: "Estado",
                  type: "select",
                  options: opts(["Activa", "Inactiva"]),
                },
                {
                  name: "criticality",
                  label: "Criticidad",
                  type: "number",
                  min: 1,
                  max: 5,
                },
                { name: "description", label: "Descripción", type: "textarea" },
              ]}
              initial={{ ...edge }}
              onSubmit={async (v) => {
                await api(`dependencies/${edge.id}`, "PATCH", v);
                await close();
              }}
            />
          ) : (
            <p>{edge.description}</p>
          )}
        </Modal>
      )}
    </>
  );
}
