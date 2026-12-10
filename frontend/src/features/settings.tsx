import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Plus,
  Sun,
  Moon,
  Monitor,
  Shield,
  LogOut,
  Upload,
  Trash2,
} from "lucide-react";
import { useApp } from "../app/context";
import { api } from "../services/api";
import { Audit, User } from "../services/types";
import { datetime } from "../services/domain";
import { Panel, Form, Modal, Table, Badge } from "../components/ui";
import { opts } from "./risks";
export const roleNames: Record<string, string> = {
  ADMIN: "Administrador",
  RISK_MANAGER: "Responsable de riesgos",
  PMO_MANAGER: "Responsable de PMO",
  PROJECT_MANAGER: "Responsable de proyecto",
  CONTROL_MANAGER: "Responsable de controles",
  AUDITOR: "Auditor",
  VIEWER: "Usuario de consulta",
};
export function Settings() {
  const { state, user, setUser, refresh, notify, can } = useApp();
  const [tab, setTab] = useState("Apariencia");
  const sessionQuery = useQuery({
    queryKey: ["sessions"],
    queryFn: () =>
      api<{ id: string; createdAt: string; expiresAt: string }[]>(
        "auth/sessions",
      ),
    enabled: tab === "Cuenta y seguridad",
  });
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () =>
      api<{ status: string; version: string; environment: string }>("health"),
    enabled: tab === "Información del sistema",
  });
  const pref = async (v: unknown) => {
    try {
      setUser(await api<User>("preferences", "PATCH", v));
      notify("Preferencia guardada");
    } catch (e) {
      notify((e as Error).message);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ESPACIO DE TRABAJO</p>
          <h1>Configuración</h1>
          <p>Ajustes persistentes de apariencia, metodología y seguridad.</p>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Secciones de configuración">
          {[
            "General",
            "Apariencia",
            "Metodología de riesgos",
            "Notificaciones",
            "Cuenta y seguridad",
            "Información del sistema",
          ].map((t) => (
            <button
              key={t}
              className={t === tab ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
        <Panel title={tab}>
          {tab === "Apariencia" && (
            <>
              <h3>Tema de la aplicación</h3>
              <div className="theme-options">
                {[
                  { value: "dark", label: "Oscuro", icon: Moon },
                  { value: "light", label: "Claro", icon: Sun },
                  { value: "system", label: "Sistema", icon: Monitor },
                ].map((t) => (
                  <button
                    key={t.value}
                    className={
                      user.preferences.theme === t.value ||
                      (!user.preferences.theme && t.value === "dark")
                        ? "active"
                        : ""
                    }
                    onClick={() => pref({ theme: t.value })}
                  >
                    <t.icon size={25} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
              <div className="setting-row">
                <span>
                  <strong>Densidad visual</strong>
                  <small>Espacio entre filas y elementos del registro.</small>
                </span>
                <select
                  aria-label="Densidad visual"
                  value={user.preferences.density ?? "comfortable"}
                  onChange={(e) => pref({ density: e.target.value })}
                >
                  <option value="comfortable">Cómoda</option>
                  <option value="compact">Compacta</option>
                </select>
              </div>
              <div className="setting-row">
                <span>
                  <strong>Navegación contraída</strong>
                  <small>Conservar el menú en formato de iconos.</small>
                </span>
                <input
                  aria-label="Navegación contraída"
                  type="checkbox"
                  checked={user.preferences.collapsed ?? false}
                  onChange={(e) => pref({ collapsed: e.target.checked })}
                />
              </div>
            </>
          )}
          {tab === "General" && (
            <>
              <div className="region-info">
                <span>
                  Región<strong>España · es-ES</strong>
                </span>
                <span>
                  Moneda<strong>Euro · EUR</strong>
                </span>
                <span>
                  Zona horaria<strong>Europe/Madrid</strong>
                </span>
                <span>
                  Fechas<strong>DD/MM/AAAA · 24 horas</strong>
                </span>
              </div>
              {can("config.write") ? (
                <Form
                  fields={[
                    { name: "name", label: "Nombre del espacio" },
                    {
                      name: "reviewDays",
                      label: "Frecuencia orientativa de revisión · días",
                      type: "number",
                      min: 1,
                      max: 365,
                    },
                  ]}
                  initial={{
                    name: state.workspace.name,
                    reviewDays: state.workspace.config.reviewDays,
                  }}
                  onSubmit={async (v) => {
                    await api("settings", "PATCH", {
                      ...state.workspace.config,
                      ...v,
                    });
                    await refresh();
                    notify("Espacio configurado");
                  }}
                />
              ) : (
                <p className="muted">
                  Solo administración puede modificar el espacio de trabajo.
                </p>
              )}
            </>
          )}
          {tab === "Metodología de riesgos" && (
            <>
              <p>
                Probabilidad e impacto se evalúan del 1 al 5. La exposición es
                su producto. Los umbrales cambian la clasificación de las
                evaluaciones existentes, conservando sus valores.
              </p>
              {can("config.write") ? (
                <Form
                  fields={[
                    {
                      name: "low",
                      label: "Límite superior · Bajo",
                      type: "number",
                      min: 1,
                      max: 22,
                    },
                    {
                      name: "moderate",
                      label: "Límite superior · Moderado",
                      type: "number",
                      min: 2,
                      max: 23,
                    },
                    {
                      name: "high",
                      label: "Límite superior · Alto",
                      type: "number",
                      min: 3,
                      max: 24,
                    },
                    {
                      name: "categories",
                      label: "Categorías · una por línea",
                      type: "textarea",
                    },
                  ]}
                  initial={{
                    ...state.workspace.config.thresholds,
                    categories: state.workspace.config.categories.join("\n"),
                  }}
                  onSubmit={async (v) => {
                    await api("settings", "PATCH", {
                      name: state.workspace.name,
                      reviewDays: state.workspace.config.reviewDays,
                      thresholds: {
                        low: v.low,
                        moderate: v.moderate,
                        high: v.high,
                      },
                      categories: String(v.categories)
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    });
                    await refresh();
                    notify("Metodología guardada");
                  }}
                />
              ) : (
                <p>
                  Umbrales actuales:{" "}
                  {JSON.stringify(state.workspace.config.thresholds)}
                </p>
              )}
              <p className="callout">
                Escala ordinal de priorización; no representa porcentajes de
                probabilidad ni pérdidas monetarias.
              </p>
            </>
          )}
          {tab === "Notificaciones" && (
            <>
              <p className="muted">
                Selecciona qué condiciones quieres ver en el centro de alertas.
                Se evalúan al consultar el estado del espacio, sin envío de
                correos.
              </p>
              {Object.entries({
                critical: "Riesgos críticos",
                increase: "Incrementos de exposición",
                review: "Evaluaciones y revisiones pendientes",
                overdue: "Acciones vencidas",
                control: "Controles inefectivos o sin revisar",
                issue: "Incidencias pendientes",
              }).map(([key, label]) => (
                <div className="setting-row" key={key}>
                  <strong>{label}</strong>
                  <input
                    type="checkbox"
                    aria-label={label}
                    checked={user.preferences.notifications?.[key] !== false}
                    onChange={async (e) => {
                      await pref({
                        notifications: {
                          ...user.preferences.notifications,
                          [key]: e.target.checked,
                        },
                      });
                      await refresh();
                    }}
                  />
                </div>
              ))}
            </>
          )}
          {tab === "Cuenta y seguridad" && (
            <>
              <h3>Sesiones activas</h3>
              <p className="muted">
                Las sesiones caducan a las ocho horas. La contraseña se almacena
                mediante Argon2id.
              </p>
              {sessionQuery.data?.map((s) => (
                <div className="summary-row" key={s.id}>
                  <span>
                    Iniciada: {datetime(s.createdAt)}
                    <small>Caduca: {datetime(s.expiresAt)}</small>
                  </span>
                  <Shield size={18} />
                </div>
              ))}
              <button
                className="button"
                onClick={async () => {
                  await api("auth/revoke", "POST");
                  await sessionQuery.refetch();
                  notify("Otras sesiones cerradas");
                }}
              >
                <LogOut size={16} />
                Cerrar otras sesiones
              </button>
              <h3>Cambiar contraseña</h3>
              <Form
                fields={[
                  {
                    name: "current",
                    label: "Contraseña actual",
                    type: "password",
                  },
                  {
                    name: "password",
                    label: "Nueva contraseña · mínimo 12 caracteres",
                    type: "password",
                  },
                ]}
                onSubmit={async (v) => {
                  await api("auth/password", "POST", v);
                  window.dispatchEvent(new Event("session-expired"));
                }}
                submit="Cambiar contraseña y cerrar sesiones"
              />
            </>
          )}
          {tab === "Información del sistema" && (
            <>
              <div className="region-info">
                <span>
                  Versión
                  <strong>{health.data?.version ?? "Comprobando…"}</strong>
                </span>
                <span>
                  API y PostgreSQL
                  <strong>
                    {health.data?.status === "ok"
                      ? "Disponibles"
                      : "Comprobando…"}
                  </strong>
                </span>
                <span>
                  Entorno<strong>Demostración local</strong>
                </span>
                <span>
                  Datos<strong>Sintéticos y reproducibles</strong>
                </span>
              </div>
              <a
                className="button"
                href="http://localhost:8093/api/docs"
                target="_blank"
                rel="noreferrer"
              >
                Documentación de la API
              </a>
              <p className="muted">
                React, TypeScript, NestJS, Prisma y PostgreSQL. Este entorno no
                acredita una certificación ni una operación comercial en
                producción.
              </p>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
export function Profile() {
  const { user, setUser, notify } = useApp();
  const [error, setError] = useState("");
  const updateAvatar = async (file: File | null) => {
    setError("");
    try {
      let avatar: string | null = null;
      if (file) {
        if (
          !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
          file.size > 250000
        )
          throw new Error("Selecciona PNG, JPEG o WebP de hasta 250 KB.");
        avatar = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }
      setUser(
        await api<User>("profile", "PATCH", {
          name: user.name,
          title: user.title,
          department: user.department,
          avatar,
        }),
      );
      notify("Fotografía actualizada");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CUENTA PERSONAL</p>
          <h1>Mi perfil</h1>
          <p>Identidad visible y datos de tu cuenta.</p>
        </div>
      </div>
      <Panel title="Datos del perfil" className="profile-panel">
        <div className="profile-photo">
          <span className="avatar large">
            {user.avatar ? (
              <img src={user.avatar} alt="Fotografía de perfil" />
            ) : (
              user.name.slice(0, 2).toUpperCase()
            )}
          </span>
          <label className="button file-button">
            <Upload size={16} />
            Cambiar fotografía
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void updateAvatar(e.target.files?.[0] ?? null)}
            />
          </label>
          {user.avatar && (
            <button
              className="icon-button"
              aria-label="Eliminar fotografía"
              onClick={() => updateAvatar(null)}
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="region-info">
          <span>
            Correo autorizado<strong>{user.email}</strong>
          </span>
          <span>
            Rol<strong>{roleNames[user.role]}</strong>
          </span>
        </div>
        <Form
          fields={[
            { name: "name", label: "Nombre visible" },
            { name: "title", label: "Cargo", required: false },
            { name: "department", label: "Departamento", required: false },
          ]}
          initial={{
            name: user.name,
            title: user.title,
            department: user.department,
          }}
          onSubmit={async (v) => {
            setUser(await api<User>("profile", "PATCH", v));
            notify("Perfil guardado");
          }}
        />
      </Panel>
    </>
  );
}
export function Users() {
  const { notify, can } = useApp();
  const query = useQuery({
    queryKey: ["users"],
    queryFn: () => api<User[]>("users"),
    enabled: can("user.manage"),
  });
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<User | null>(null);
  if (!can("user.manage")) return <p>Tu rol no permite gestionar usuarios.</p>;
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h1>Usuarios y permisos</h1>
          <p>Siete roles con permisos aplicados por el servidor.</p>
        </div>
        <button className="button primary" onClick={() => setCreate(true)}>
          <Plus size={17} />
          Crear usuario
        </button>
      </div>
      <Panel title="Miembros del espacio">
        {query.error && <p className="error">{query.error.message}</p>}
        <Table
          data={query.data ?? []}
          columns={[
            {
              accessorKey: "name",
              header: "Nombre",
              cell: ({ row }) => (
                <button
                  className="row-title"
                  onClick={() => setSelected(row.original)}
                >
                  {row.original.name}
                </button>
              ),
            },
            { accessorKey: "email", header: "Correo" },
            { accessorFn: (u) => roleNames[u.role], id: "role", header: "Rol" },
            {
              accessorFn: (u) => (u.active ? "Activo" : "Desactivado"),
              id: "active",
              header: "Estado",
            },
            {
              accessorFn: (u) => u.permissions.length,
              id: "permissions",
              header: "Permisos específicos",
            },
          ]}
        />
      </Panel>
      {create && (
        <Modal title="Crear usuario" onClose={() => setCreate(false)}>
          <Form
            fields={[
              { name: "name", label: "Nombre visible" },
              { name: "email", label: "Correo electrónico", type: "email" },
              {
                name: "role",
                label: "Rol",
                type: "select",
                options: Object.entries(roleNames).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
              {
                name: "password",
                label: "Contraseña temporal · mínimo 12 caracteres",
                type: "password",
              },
            ]}
            initial={{ role: "VIEWER" }}
            onSubmit={async (v) => {
              await api("users", "POST", v);
              await query.refetch();
              setCreate(false);
              notify("Usuario creado");
            }}
          />
        </Modal>
      )}
      {selected && (
        <Modal
          title={"Permisos · " + selected.name}
          onClose={() => setSelected(null)}
        >
          <p>
            Los cambios de rol invalidan las sesiones del usuario. No puedes
            cambiar tus propios permisos.
          </p>
          <div className="permission-list">
            {selected.permissions.map((p) => (
              <Badge key={p}>{p}</Badge>
            ))}
          </div>
          <Form
            fields={[
              {
                name: "role",
                label: "Rol",
                type: "select",
                options: Object.entries(roleNames).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
              {
                name: "active",
                label: "Estado",
                type: "select",
                options: opts(["Activo", "Desactivado"]),
              },
            ]}
            initial={{
              role: selected.role,
              active: selected.active ? "Activo" : "Desactivado",
            }}
            onSubmit={async (v) => {
              await api(`users/${selected.id}`, "PATCH", {
                role: v.role,
                active: v.active === "Activo",
              });
              await query.refetch();
              setSelected(null);
              notify("Permisos actualizados");
            }}
          />
        </Modal>
      )}
    </>
  );
}
export function AuditPage() {
  const { can } = useApp();
  const [selected, setSelected] = useState<Audit | null>(null);
  const query = useQuery({
    queryKey: ["audit"],
    queryFn: () => api<Audit[]>("audit"),
    enabled: can("audit"),
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TRAZABILIDAD</p>
          <h1>Auditoría</h1>
          <p>
            Últimos 500 eventos del espacio autorizado. Historial protegido por
            permisos, sin declaración de inmutabilidad.
          </p>
        </div>
      </div>
      <Panel title="Registro de actividad">
        {query.error ? (
          <p className="error">{query.error.message}</p>
        ) : (
          <Table
            data={query.data ?? []}
            columns={[
              {
                accessorKey: "createdAt",
                header: "Fecha",
                cell: ({ getValue }) => datetime(getValue() as string),
              },
              { accessorKey: "actor", header: "Actor" },
              {
                accessorKey: "action",
                header: "Operación",
                cell: ({ row }) => (
                  <button
                    className="row-title"
                    onClick={() => setSelected(row.original)}
                  >
                    {row.original.action}
                  </button>
                ),
              },
              { accessorKey: "entity", header: "Entidad" },
              { accessorKey: "entityId", header: "Identificador" },
            ]}
          />
        )}
      </Panel>
      {selected && (
        <Modal
          title="Detalle del evento de auditoría"
          onClose={() => setSelected(null)}
          wide
        >
          <p>
            {selected.action} · {selected.actor} ·{" "}
            {datetime(selected.createdAt)}
          </p>
          <h3>Antes</h3>
          <pre>
            {JSON.stringify(selected.before, null, 2) ?? "Sin valor previo"}
          </pre>
          <h3>Después</h3>
          <pre>
            {JSON.stringify(selected.after, null, 2) ?? "Sin valor posterior"}
          </pre>
        </Modal>
      )}
    </>
  );
}
