import type { ReactNode } from "react";
import { useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bot,
  CheckSquare,
  Cpu,
  FileSearch,
  FileUp,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Settings as SettingsIcon,
  ShieldCheck,
  Users,
} from "lucide-react";
import { clearSession, getSessionUser, getToken } from "./api";
import Audit from "./pages/Audit";
import CaseDetail from "./pages/CaseDetail";
import Cases from "./pages/Cases";
import Copilot from "./pages/Copilot";
import Dashboard from "./pages/Dashboard";
import DocumentIngestion from "./pages/DocumentIngestion";
import Entities from "./pages/Entities";
import EntityDetail from "./pages/EntityDetail";
import Evidence from "./pages/Evidence";
import EvidenceDetail from "./pages/EvidenceDetail";
import ExtractionReview from "./pages/ExtractionReview";
import GraphExplorer from "./pages/GraphExplorer";
import Login from "./pages/Login";
import NlpWorkspace from "./pages/NlpWorkspace";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

function RequireAuth({ children }: { children: JSX.Element }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  return children;
}

function RequireRoles({ roles, children }: { roles: string[]; children: JSX.Element }) {
  const user = getSessionUser();
  if (!user || !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

const PRIMARY_NAV: [string, string, ReactNode][] = [
  ["/dashboard", "Dashboard", <LayoutDashboard size={16} />],
  ["/cases", "Case Management", <FolderKanban size={16} />],
  ["/graph", "Network Graph", <Network size={16} />],
  ["/documents", "Document Ingestion", <FileUp size={16} />],
  ["/nlp", "NLP Extraction", <Cpu size={16} />],
  ["/review", "Extraction Review", <CheckSquare size={16} />],
  ["/reports", "Reports", <BarChart3 size={16} />],
  ["/settings", "Settings", <SettingsIcon size={16} />],
];

const SECONDARY_NAV: [string, string, ReactNode][] = [
  ["/entities", "Entity Directory", <Users size={16} />],
  ["/evidence", "Evidence Ledger", <FileSearch size={16} />],
  ["/copilot", "AI Copilot", <Bot size={16} />],
  ["/audit", "Audit Logs", <Activity size={16} />],
];

function Shell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const loc = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const sessionUser = getSessionUser();
  const role = sessionUser?.role || "investigator";
  const visibleSecondaryNav = SECONDARY_NAV.filter(
    ([to]) => to !== "/audit" || role === "supervisor" || role === "admin"
  );

  const allItems = [...PRIMARY_NAV, ...visibleSecondaryNav];
  const crumb = allItems.find(([to]) => loc.pathname.startsWith(to))?.[1] ?? "Workspace";

  return (
    <div className={`shell ${navOpen ? "nav-open" : ""}`}>
      <button className="mobile-nav-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />
      <aside className="nav">
        <div className="brand">
          <div className="brand-icon">N</div>
          <div className="brand-text">
            <span className="brand-name">NETRA</span>
            <span className="brand-sub">SIH 26189 Academic Prototype</span>
          </div>
        </div>

        <div className="nav-section">Core Modules</div>
        {PRIMARY_NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} onClick={() => setNavOpen(false)} className={({ isActive }) => (isActive ? "active" : "")}>
            {icon}
            <span>{label}</span>
          </NavLink>
        ))}

        <div className="nav-section">Investigation Tools</div>
        {visibleSecondaryNav.map(([to, label, icon]) => (
          <NavLink key={to} to={to} onClick={() => setNavOpen(false)} className={({ isActive }) => (isActive ? "active" : "")}>
            {icon}
            <span>{label}</span>
          </NavLink>
        ))}

        <div className="nav-foot">
          <button
            className="linkish"
            onClick={() => {
              clearSession();
              navigate("/login");
            }}
          >
            <LogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="row" style={{ gap: 12 }}>
            <button className="mobile-nav-toggle" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
              <Menu size={18} />
            </button>
            <div className="topbar-crumb">
              <span className="topbar-dot" />
              <span>NETRA</span>
              <span className="muted">/</span>
              <span>{crumb}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className="mono muted" style={{ fontSize: 12 }}>{sessionUser?.username}</span>
            <span className="chip accent" style={{ textTransform: "uppercase" }}>{role}</span>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <Shell>
              <Routes>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/cases" element={<Cases />} />
                <Route path="/cases/:id" element={<CaseDetail />} />
                <Route path="/graph" element={<GraphExplorer />} />
                <Route path="/documents" element={<DocumentIngestion />} />
                <Route path="/nlp" element={<NlpWorkspace />} />
                <Route path="/review" element={<ExtractionReview />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/entities" element={<Entities />} />
                <Route path="/entities/:id" element={<EntityDetail />} />
                <Route path="/evidence" element={<Evidence />} />
                <Route path="/evidence/:id" element={<EvidenceDetail />} />
                <Route path="/copilot" element={<Copilot />} />
                <Route
                  path="/audit"
                  element={
                    <RequireRoles roles={["supervisor", "admin"]}>
                      <Audit />
                    </RequireRoles>
                  }
                />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Shell>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
