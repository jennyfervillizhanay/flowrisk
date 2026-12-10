import {
  useState,
  useRef,
  useEffect,
  useContext,
  ReactNode,
  FormEvent,
} from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
  X,
  LoaderCircle,
  Info,
} from "lucide-react";
import { tone } from "../services/domain";
import { AppContext } from "../app/context";
import { api } from "../services/api";
import { User } from "../services/types";
import { VisibilityState, SortingState } from "@tanstack/react-table";
export function Badge({ children }: { children: string }) {
  return <span className={`badge ${tone(children)}`}>{children}</span>;
}
export function Panel({
  title,
  children,
  tools,
  className = "",
}: {
  title: string;
  children: ReactNode;
  tools?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <h2>{title}</h2>
        {tools}
      </div>
      {children}
    </section>
  );
}
export function Help({ text }: { text: string }) {
  return (
    <span className="help" tabIndex={0} role="note" aria-label={text}>
      <Info size={15} />
      <span className="tooltip">{text}</span>
    </span>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "modal wide" : "modal"}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Cerrar">
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export type Field = {
  name: string;
  label: string;
  type?:
    | "text"
    | "textarea"
    | "number"
    | "date"
    | "password"
    | "email"
    | "select"
    | "multiselect";
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  hint?: string;
};
export function Form({
  fields,
  initial = {},
  onSubmit,
  submit = "Guardar",
  children,
}: {
  fields: Field[];
  initial?: Record<string, unknown>;
  onSubmit: (v: Record<string, unknown>) => Promise<unknown>;
  submit?: string;
  children?: ReactNode;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const handle = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const values: Record<string, unknown> = {};
    fields.forEach((f) => {
      const value = data.get(f.name);
      values[f.name] =
        f.type === "number"
          ? value === ""
            ? undefined
            : Number(value)
          : f.type === "date"
            ? new Date(`${value}T12:00:00+01:00`).toISOString()
            : f.type === "multiselect"
              ? data.getAll(f.name)
              : String(value ?? "");
    });
    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={handle} className="form">
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.name} className={f.type === "textarea" ? "span-2" : ""}>
            <span>{f.label}</span>
            {f.type === "textarea" ? (
              <textarea
                name={f.name}
                defaultValue={String(initial[f.name] ?? "")}
                required={f.required !== false}
                maxLength={2000}
                rows={3}
              />
            ) : f.type === "select" || f.type === "multiselect" ? (
              <select
                name={f.name}
                multiple={f.type === "multiselect"}
                defaultValue={
                  f.type === "multiselect"
                    ? ((initial[f.name] as string[]) ?? [])
                    : String(initial[f.name] ?? f.options?.[0]?.value ?? "")
                }
                required={f.required !== false}
              >
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={f.name}
                type={f.type ?? "text"}
                min={f.min}
                max={f.max}
                minLength={f.type === "password" ? 12 : undefined}
                maxLength={f.type === "password" ? 128 : 200}
                required={f.required !== false}
                defaultValue={String(
                  initial[f.name] ??
                    (f.type === "date"
                      ? new Date().toISOString().slice(0, 10)
                      : ""),
                )}
              />
            )}{" "}
            {f.hint && <small>{f.hint}</small>}
          </label>
        ))}
      </div>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer className="form-footer">
        <button className="button primary" disabled={busy}>
          {busy ? <LoaderCircle size={16} className="spin" /> : null}
          {busy ? "Guardando…" : submit}
        </button>
      </footer>
    </form>
  );
}
export function Table<T>({
  data,
  columns,
  search = "Buscar en el registro",
  initialSearch = "",
}: {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  search?: string;
  initialSearch?: string;
}) {
  const context = useContext(AppContext);
  const key = `table:${window.location.pathname}:${columns.map((c) => c.id ?? ("accessorKey" in c ? String(c.accessorKey) : "")).join(",")}`;
  const saved = (context?.user.preferences.savedView?.[key] ?? {}) as {
    search?: string;
    visibility?: VisibilityState;
    sorting?: SortingState;
  };
  const [filter, setFilter] = useState(initialSearch || saved.search || "");
  const [columnsOpen, setColumnsOpen] = useState(false);
  const table = useReactTable({
    data,
    columns,
    state: { globalFilter: filter },
    onGlobalFilterChange: setFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 10 },
      columnVisibility: saved.visibility ?? {},
      sorting: saved.sorting ?? [],
    },
  });
  return (
    <div className="table-component">
      <div className="table-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label={search}
            placeholder={search}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <span className="muted">
          {table.getFilteredRowModel().rows.length} resultados
        </span>
        <div className="columns-menu">
          <button
            className="button subtle"
            onClick={() => setColumnsOpen(!columnsOpen)}
            aria-expanded={columnsOpen}
          >
            <Columns3 size={16} /> Columnas
          </button>
          {columnsOpen && (
            <div className="popover">
              <button
                onClick={async () => {
                  if (!context) return;
                  try {
                    const current = table.getState();
                    context.setUser(
                      await api<User>("preferences", "PATCH", {
                        savedView: {
                          ...context.user.preferences.savedView,
                          [key]: {
                            search: filter,
                            visibility: current.columnVisibility,
                            sorting: current.sorting,
                          },
                        },
                      }),
                    );
                    setColumnsOpen(false);
                    context.notify("Columnas, orden y búsqueda guardados");
                  } catch (e) {
                    context.notify((e as Error).message);
                  }
                }}
              >
                Guardar presentación
              </button>
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      checked={c.getIsVisible()}
                      onChange={c.getToggleVisibilityHandler()}
                    />
                    {typeof c.columnDef.header === "string"
                      ? c.columnDef.header
                      : c.id}
                  </label>
                ))}
            </div>
          )}
        </div>
      </div>
      <div
        className="table-scroll"
        tabIndex={0}
        aria-label="Tabla con desplazamiento horizontal"
      >
        <table>
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th key={h.id}>
                    {h.isPlaceholder ? null : (
                      <button
                        onClick={h.column.getToggleSortingHandler()}
                        disabled={!h.column.getCanSort()}
                      >
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {h.column.getCanSort() && <ArrowDownUp size={12} />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!table.getRowModel().rows.length && (
          <div className="empty">No hay registros con estos criterios.</div>
        )}
      </div>
      <div className="pagination">
        <span>
          Página {table.getState().pagination.pageIndex + 1} de{" "}
          {Math.max(1, table.getPageCount())}
        </span>
        <select
          aria-label="Filas por página"
          value={table.getState().pagination.pageSize}
          onChange={(e) => table.setPageSize(Number(e.target.value))}
        >
          {[10, 20, 50].map((n) => (
            <option key={n} value={n}>
              {n} filas
            </option>
          ))}
        </select>
        <button
          className="icon-button"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
          aria-label="Página anterior"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          className="icon-button"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
          aria-label="Página siguiente"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
