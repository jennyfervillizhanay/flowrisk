import { useState } from "react";
import { Upload, FileCheck2 } from "lucide-react";
import { useApp } from "../app/context";
import { api } from "../services/api";
import { Panel, Table } from "../components/ui";
type Preview = { headers: string[]; rows: string[][] };
const fields = [
  ["title", "Título"],
  ["cause", "Causa"],
  ["event", "Evento"],
  ["consequence", "Consecuencia"],
  ["category", "Categoría"],
  ["owner", "Responsable"],
];
export function Imports() {
  const { state, can, refresh, notify } = useApp();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [project, setProject] = useState(state.projects[0]?.id ?? "");
  const [review, setReview] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    created: number;
    duplicates: number;
  } | null>(null);
  const mapped =
    preview?.rows.map((row) =>
      Object.fromEntries(fields.map(([key]) => [key, row[mapping[key]] ?? ""])),
    ) ?? [];
  const invalid = mapped.filter((row) =>
    fields.some(([key]) => row[key].trim().length < 3),
  );
  async function load(file: File) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (file.size > 300000) throw new Error("El archivo supera 300 KB.");
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const data = await api<Preview>("imports/preview", "POST", {
        format: file.name.toLowerCase().endsWith(".xlsx") ? "xlsx" : "csv",
        content,
      });
      setPreview(data);
      setMapping(
        Object.fromEntries(
          fields.map(([key, label]) => [
            key,
            Math.max(
              0,
              data.headers.findIndex(
                (h) =>
                  h.toLowerCase() === key ||
                  h.toLowerCase() === label.toLowerCase(),
              ),
            ),
          ]),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">INCORPORACIÓN DE DATOS</p>
          <h1>Importaciones</h1>
          <p>
            CSV y XLSX con previsualización, mapeo, validación y detección de
            duplicados.
          </p>
        </div>
      </div>
      <Panel title="Importar registro de riesgos">
        <p className="muted">
          Hasta 100 registros y 300 KB. CSV UTF-8 separado por punto y coma o
          coma. XLSX: primera hoja con cabecera en la primera fila. Los riesgos
          se registran como Identificados y se evalúan después.
        </p>
        {can("risk.write") && (
          <label className="button file-button">
            <Upload size={17} />
            {busy ? "Procesando…" : "Seleccionar CSV o XLSX"}
            <input
              type="file"
              accept=".csv,.xlsx"
              disabled={busy}
              onChange={(e) => {
                if (e.target.files?.[0]) void load(e.target.files[0]);
              }}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {result && (
          <div className="callout">
            <FileCheck2 size={20} /> {result.created} riesgos creados ·{" "}
            {result.duplicates} duplicados omitidos. Cada creación queda
            registrada en Auditoría.
          </div>
        )}
        {preview && (
          <>
            <h3>Mapeo de columnas</h3>
            <div className="mapping-grid">
              {fields.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <select
                    value={mapping[key]}
                    onChange={(e) =>
                      setMapping({ ...mapping, [key]: Number(e.target.value) })
                    }
                  >
                    {preview.headers.map((h, i) => (
                      <option value={i} key={i}>
                        {h || `Columna ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="filter-bar">
              <label>
                Proyecto de destino
                <select
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                >
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Próxima revisión
                <input
                  type="date"
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                />
              </label>
            </div>
            <h3>Previsualización · {mapped.length} registros</h3>
            <Table
              data={mapped}
              columns={fields.map(([key, header]) => ({
                accessorKey: key,
                header,
              }))}
            />
            <p className={invalid.length ? "error" : "muted"}>
              {invalid.length
                ? `${invalid.length} filas contienen campos incompletos (mínimo 3 caracteres). Corrige el origen o el mapeo.`
                : "Campos obligatorios completos. Los duplicados se detectan por título y proyecto."}
            </p>
            <button
              className="button primary"
              disabled={busy || invalid.length > 0 || !review}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const result = await api<{
                    created: number;
                    duplicates: number;
                  }>("imports/confirm", "POST", {
                    projectId: project,
                    reviewAt: new Date(
                      `${review}T12:00:00+01:00`,
                    ).toISOString(),
                    rows: mapped,
                  });
                  setResult(result);
                  setPreview(null);
                  await refresh();
                  notify("Importación finalizada");
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirmar importación
            </button>
          </>
        )}
      </Panel>
    </>
  );
}
