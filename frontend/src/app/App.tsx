import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Routes,
  Route,
  NavLink,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Home,
  TriangleAlert,
  Grid2X2,
  ClipboardCheck,
  ShieldCheck,
  Layers3,
  GitBranch,
  Zap,
  ListChecks,
  FlaskConical,
  Scale,
  ChartNoAxesColumn,
  Upload,
  Users,
  History,
  Settings as SettingsIcon,
  Search,
  Bell,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  UserRound,
  Menu,
  X,
  Eye,
  EyeOff,
  LoaderCircle,
} from "lucide-react";
import { AppContext } from "./context";
import { api, setCsrf } from "../services/api";
import { State, User } from "../services/types";
import { alerts } from "../services/domain";
import { Panel, Modal, Badge } from "../components/ui";
import { Dashboard } from "../features/dashboard";
import { Matrix } from "../features/matrix";
import { Risks, RiskDetail, Assessments } from "../features/risks";
import {
  Controls,
  Assets,
  Plans,
  Issues,
  Decisions,
} from "../features/catalogs";
import { Dependencies } from "../features/dependencies";
import { Scenarios } from "../features/scenarios";
import { Reports } from "../features/reports";
import {
  Settings,
  Profile,
  Users as UsersPage,
  AuditPage,
  roleNames,
} from "../features/settings";
import { Imports } from "../features/imports";
const navGroups = [
  {
    name: "PRINCIPAL",
    items: [
      { to: "/", label: "Vista general", icon: Home },
      { to: "/riesgos", label: "Registro de riesgos", icon: TriangleAlert },
      { to: "/matriz", label: "Matriz de riesgos", icon: Grid2X2 },
      { to: "/evaluaciones", label: "Evaluaciones", icon: ClipboardCheck },
      { to: "/controles", label: "Controles", icon: ShieldCheck },
      { to: "/activos", label: "Activos y servicios", icon: Layers3 },
      { to: "/dependencias", label: "Dependencias", icon: GitBranch },
      { to: "/incidencias", label: "Incidencias", icon: Zap },
    ],
  },
  {
    name: "RESPUESTA Y GOBERNANZA",
    items: [
      { to: "/planes", label: "Planes de respuesta", icon: ListChecks },
      {
        to: "/escenarios",
        label: "Análisis de escenarios",
        icon: FlaskConical,
      },
      { to: "/decisiones", label: "Revisiones y decisiones", icon: Scale },
      { to: "/informes", label: "Informes", icon: ChartNoAxesColumn },
    ],
  },
  {
    name: "GESTIÓN",
    items: [
      { to: "/importaciones", label: "Importaciones", icon: Upload },
      {
        to: "/usuarios",
        label: "Usuarios y permisos",
        icon: Users,
        permission: "user.manage",
      },
      {
        to: "/auditoria",
        label: "Auditoría",
        icon: History,
        permission: "audit",
      },
      { to: "/configuracion", label: "Configuración", icon: SettingsIcon },
    ],
  },
];
function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="login-page">
      <div className="login-card">
        <img
          src="/brand/horizontal.svg"
          alt="FlowRisk"
          className="login-logo"
        />
        <h1>Accede a tu espacio</h1>
        <p>Gestión preventiva de riesgos y dependencias.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = new FormData(e.currentTarget);
            try {
              const result = await api<{ user: User; csrf: string }>(
                "auth/login",
                "POST",
                { email: data.get("email"), password: data.get("password") },
              );
              setCsrf(result.csrf);
              onLogin(result.user);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Correo electrónico
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="nombre@organizacion.es"
            />
          </label>
          <label>
            Contraseña
            <div className="password-field">
              <input
                name="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
                maxLength={128}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={17} /> : null}
            {busy ? "Accediendo…" : "Iniciar sesión"}
          </button>
        </form>
        <div className="login-foot">
          <span className="demo-dot" /> Entorno local · Datos sintéticos de
          demostración
        </div>
      </div>
      <p className="login-bottom">
        FlowRisk · Gestión de riesgos y dependencias
      </p>
    </main>
  );
}
function AlertsPage() {
  return <AlertsContent />;
}
import { useApp } from "./context";
function AlertsContent() {
  const { state, user, setUser, notify, openRisk } = useApp();
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const all = alerts(state);
  const acknowledged = user.preferences.acknowledged ?? [];
  const items = all.filter((a) => showAll || !acknowledged.includes(a.id));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SEGUIMIENTO PREVENTIVO</p>
          <h1>Alertas</h1>
          <p>
            Condiciones actuales verificables. Reconocer una alerta no resuelve
            su condición de origen.
          </p>
        </div>
        <label className="check-label">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
          />
          Mostrar reconocidas
        </label>
      </div>
      <Panel
        title={`${items.length} alertas ${showAll ? "actuales" : "pendientes"}`}
      >
        <div className="full-alert-list">
          {items.map((a) => (
            <div key={a.id}>
              <span>
                <Badge>{a.severity}</Badge>
                <strong>{a.title}</strong>
                <small>{a.detail}</small>
              </span>
              <div className="action-row">
                <button
                  className="button"
                  onClick={() =>
                    a.riskId ? openRisk(a.riskId) : navigate(a.route)
                  }
                >
                  Consultar
                </button>
                <button
                  className="button subtle"
                  disabled={acknowledged.includes(a.id)}
                  onClick={async () => {
                    setUser(
                      await api<User>("preferences", "PATCH", {
                        acknowledged: [...acknowledged, a.id],
                      }),
                    );
                    notify("Alerta reconocida");
                  }}
                >
                  {acknowledged.includes(a.id) ? "Reconocida" : "Reconocer"}
                </button>
              </div>
            </div>
          ))}
        </div>
        {!items.length && (
          <p className="empty">No hay alertas pendientes de reconocer.</p>
        )}
      </Panel>
    </>
  );
}
export function App() {
  const client = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState("");
  const [riskId, setRiskId] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mobile, setMobile] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    api<{ user: User; csrf: string }>("auth/me")
      .then((r) => {
        setCsrf(r.csrf);
        setUser(r.user);
      })
      .catch(() => {})
      .finally(() => setReady(true));
    const expired = () => {
      setUser(null);
      client.clear();
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, [client]);
  useEffect(() => {
    // Set initial theme: default to dark for new installations,
    // respect user preferences if explicitly set, otherwise follow system
    const theme = user?.preferences.theme ?? "dark";
    const apply = () =>
      (document.documentElement.dataset.theme =
        theme === "system"
          ? "dark"
          : theme === "dark"
          ? "dark"
          : "light");
    apply();
    // Listen for system changes but keep explicit preference
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (user?.preferences.theme === "system") {
        document.documentElement.dataset.theme =
          media.matches ? "dark" : "light";
      }
    };
    media.addEventListener("change", handleChange);
    // Set density
    document.documentElement.dataset.density =
      user?.preferences.density ?? "comfortable";
    return () => {
      media.removeEventListener("change", handleChange);
    };
  }, [user?.preferences]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  const query = useQuery({
    queryKey: ["state", user?.id],
    queryFn: () => api<State>("state"),
    enabled: !!user,
    refetchOnWindowFocus: true,
  });
  if (!ready)
    return (
      <main className="loading-screen">
        <LoaderCircle className="spin" />
        Cargando FlowRisk…
      </main>
    );
  if (!user)
    return (
      <Login
        onLogin={(u) => {
          setUser(u);
          navigate("/");
        }}
      />
    );
  if (query.error)
    return (
      <main className="loading-screen">
        <p className="error">{query.error.message}</p>
        <button className="button" onClick={() => query.refetch()}>
          Reintentar
        </button>
      </main>
    );
  if (!query.data)
    return (
      <main className="loading-screen">
        <LoaderCircle className="spin" />
        Cargando espacio de trabajo…
      </main>
    );
  const state = query.data;
  const can = (p: string) => user.permissions.includes(p);
  const refresh = () => client.invalidateQueries({ queryKey: ["state"] });
  const collapsed = user.preferences.collapsed ?? false;
  const pending = alerts(state).filter(
    (a) => !user.preferences.acknowledged?.includes(a.id),
  ).length;
  const logout = async () => {
    try {
      await api("auth/logout", "POST");
      setUser(null);
      client.clear();
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  const openRisk = (id: string) => {
    setRiskId(id);
    setSearchOpen(false);
  };
  const matches = search.trim()
    ? state.risks
        .filter((r) =>
          `${r.code} ${r.title} ${r.owner}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .slice(0, 12)
    : [];
  return (
    <AppContext.Provider
      value={{ state, user, setUser, refresh, notify: setToast, openRisk, can }}
    >
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <div className={`app-shell ${collapsed ? "collapsed" : ""}`}>
        <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
          <div className="brand-row">
            <Link
              className="brand"
              to="/"
              aria-label="FlowRisk · Vista general"
            >
              <img src="/brand/isotype.svg" alt="" />
              <span>FlowRisk</span>
            </Link>
            <button
              className="icon-button collapse-button"
              aria-label={
                collapsed ? "Expandir navegación" : "Contraer navegación"
              }
              onClick={async () => {
                setUser(
                  await api<User>("preferences", "PATCH", {
                    collapsed: !collapsed,
                  }),
                );
              }}
            >
              {collapsed ? (
                <PanelLeftOpen size={17} />
              ) : (
                <PanelLeftClose size={17} />
              )}
            </button>
            <button
              className="icon-button mobile-close"
              aria-label="Cerrar navegación"
              onClick={() => setMobile(false)}
            >
              <X size={20} />
            </button>
          </div>
          <nav className="main-nav" aria-label="Navegación principal">
            {navGroups.map((g) => (
              <details open key={g.name} className="nav-group">
                <summary>
                  {g.name}
                  <ChevronDown size={12} />
                </summary>
                <div>
                  {g.items
                    .filter(
                      (i) =>
                        !("permission" in i) || can(i.permission as string),
                    )
                    .map((i) => (
                      <NavLink
                        key={i.to}
                        to={i.to}
                        end={i.to === "/"}
                        title={collapsed ? i.label : undefined}
                      >
                        <i.icon size={20} strokeWidth={1.6} />
                        <span>{i.label}</span>
                      </NavLink>
                    ))}
                </div>
              </details>
            ))}
          </nav>
          <div className="scenario-card">
            <div className="layer-art" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <h2>Análisis de escenarios</h2>
            <p>Explora hipótesis y recorre sus dependencias.</p>
            <Link
              className="button"
              style={{
                marginTop: 16,
                border: "1px solid var(--orange)",
                color: "var(--orange)",
                background: "transparent",
                padding: "8px 16px",
                borderRadius: 6,
              }}
              to="/escenarios">
              Explorar escenarios
            </Link>
          </div>
          <div className="sidebar-foot">
            <span className="demo-dot" />
            <span>Demo · Datos sintéticos</span>
          </div>
        </aside>
        {mobile && (
          <button
            className="mobile-scrim"
            aria-label="Cerrar navegación"
            onClick={() => setMobile(false)}
          />
        )}
        <div className="main-column">
          <header className="topbar">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobile(true)}
              aria-label="Abrir navegación"
            >
              <Menu size={22} />
            </button>
            <button
              className="global-search"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={20} />
              <span>Buscar riesgos, controles o activos…</span>
              <kbd>⌘ K</kbd>
            </button>
            <div className="topbar-right">
              <Link
                to="/alertas"
                className="icon-button notification-button"
                aria-label={`Notificaciones: ${pending} pendientes`}
              >
                <Bell size={22} />
                {pending > 0 && <i />}
              </Link>
              <span className="topbar-divider" />
              <details className="user-menu">
                <summary>
                  <span className="avatar">
                    {user.avatar ? (
                      <img src={user.avatar} alt="" />
                    ) : (
                      user.name.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <span className="user-info">
                    <strong>{user.name}</strong>
                    <small>{roleNames[user.role]}</small>
                  </span>
                  <ChevronDown size={16} />
                </summary>
                <div className="popover">
                  <Link to="/perfil">
                    <UserRound size={17} />
                    Mi perfil
                  </Link>
                  <Link to="/configuracion">
                    <SettingsIcon size={17} />
                    Configuración
                  </Link>
                  <button onClick={logout}>
                    <LogOut size={17} />
                    Cerrar sesión
                  </button>
                </div>
              </details>
            </div>
          </header>
          <main id="main" className="main-content">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/riesgos" element={<Risks />} />
              <Route
                path="/matriz"
                element={
                  <>
                    <div className="page-heading">
                      <div>
                        <p className="eyebrow">EXPOSICIÓN Y PRIORIDAD</p>
                        <h1>Matriz de exposición</h1>
                        <p>
                          Probabilidad × impacto. Selecciona una combinación
                          para consultar sus riesgos activos.
                        </p>
                      </div>
                    </div>
                    <Matrix />
                  </>
                }
              />
              <Route path="/evaluaciones" element={<Assessments />} />
              <Route path="/controles" element={<Controls />} />
              <Route path="/activos" element={<Assets />} />
              <Route path="/dependencias" element={<Dependencies />} />
              <Route path="/incidencias" element={<Issues />} />
              <Route path="/planes" element={<Plans />} />
              <Route path="/escenarios" element={<Scenarios />} />
              <Route path="/decisiones" element={<Decisions />} />
              <Route path="/informes" element={<Reports />} />
              <Route path="/importaciones" element={<Imports />} />
              <Route path="/usuarios" element={<UsersPage />} />
              <Route path="/auditoria" element={<AuditPage />} />
              <Route path="/configuracion" element={<Settings />} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/alertas" element={<AlertsPage />} />
              <Route
                path="*"
                element={
                  <Panel title="Página no encontrada">
                    <Link to="/">Volver a la vista general</Link>
                  </Panel>
                }
              />
            </Routes>
            <footer className="content-footer">
              <span>FlowRisk · {state.workspace.name}</span>
              <span>Datos sintéticos de demostración</span>
            </footer>
          </main>
        </div>
      </div>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {riskId && <RiskDetail id={riskId} onClose={() => setRiskId("")} />}
      {searchOpen && (
        <Modal
          title="Búsqueda global"
          onClose={() => {
            setSearchOpen(false);
            setSearch("");
          }}
        >
          <label className="search-field modal-search">
            <Search size={20} />
            <input
              ref={searchRef}
              autoFocus
              aria-label="Buscar en FlowRisk"
              placeholder="Código, nombre o responsable…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="search-results">
            {matches.map((r) => (
              <button key={r.id} onClick={() => openRisk(r.id)}>
                <TriangleAlert size={18} />
                <span>
                  <strong>{r.title}</strong>
                  <small>
                    {r.code} · {r.owner}
                  </small>
                </span>
              </button>
            ))}
            {search.trim() &&
              state.controls
                .filter((c) =>
                  c.name.toLowerCase().includes(search.toLowerCase()),
                )
                .slice(0, 4)
                .map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      navigate("/controles");
                      setSearchOpen(false);
                    }}
                  >
                    <ShieldCheck size={18} />
                    <span>
                      {c.code} · {c.name}
                    </span>
                  </button>
                ))}
            {search.trim() &&
              state.assets
                .filter((a) =>
                  a.name.toLowerCase().includes(search.toLowerCase()),
                )
                .slice(0, 4)
                .map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      navigate("/activos");
                      setSearchOpen(false);
                    }}
                  >
                    <Layers3 size={18} />
                    <span>
                      {a.code} · {a.name}
                    </span>
                  </button>
                ))}
            {!search.trim() && (
              <p className="empty">
                Busca en riesgos, controles y activos del espacio autorizado.
              </p>
            )}
          </div>
        </Modal>
      )}
    </AppContext.Provider>
  );
}
