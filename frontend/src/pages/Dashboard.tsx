import cytoscape from "cytoscape";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FileUp, FolderKanban, Network } from "lucide-react";
import { api } from "../api";

type DashboardData = {
  dataset_label: string;
  cases: number;
  entities: number;
  evidence: number;
  relationships: number;
  documents: number;
  extracted_entities: number;
  reviewed_entities: number;
  entity_distribution: { category: string; count: number }[];
  case_status_distribution: { status: string; count: number }[];
  document_stats: {
    total: number;
    processed: number;
    pending: number;
    error: number;
    avg_processing_time_ms: number;
  };
  recent_activity: { id: number; username: string; action: string; detail: string; created_at: string }[];
  key_entities: { id: string; name: string; entity_type: string; value: number }[];
};

type Graph = {
  nodes: { id: string; name: string; entity_type: string }[];
  edges: { id: string; source: string; target: string; rel_type: string }[];
};

const CAT_COLORS: Record<string, string> = {
  person: "#2563eb",
  organization: "#0d9488",
  location: "#d97706",
  equipment: "#4f46e5",
  identifier: "#475569",
  event: "#7c3aed",
  transaction: "#dc2626",
  case: "#0f172a",
};

export default function Dashboard() {
  const previewEl = useRef<HTMLDivElement>(null);
  const [stats, setStats] = useState<DashboardData | null>(null);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api<DashboardData>("/api/dashboard"), api<Graph>("/api/graph")])
      .then(([d, g]) => {
        setStats(d);
        setGraph(g);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!previewEl.current || !graph || graph.nodes.length === 0) return;
    const cy = cytoscape({
      container: previewEl.current,
      elements: [
        ...graph.nodes.slice(0, 35).map((n) => ({ data: { id: n.id, label: n.name, entity_type: n.entity_type } })),
        ...graph.edges
          .filter((e) => graph.nodes.slice(0, 35).some((n) => n.id === e.source) && graph.nodes.slice(0, 35).some((n) => n.id === e.target))
          .map((e) => ({ data: { id: e.id, source: e.source, target: e.target } })),
      ],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "font-size": 9,
            color: "#0f172a",
            "text-valign": "bottom",
            "text-margin-y": 4,
            width: 20,
            height: 20,
            "background-color": (ele: cytoscape.NodeSingular) => CAT_COLORS[ele.data("entity_type")] || "#475569",
          },
        },
        {
          selector: "edge",
          style: { width: 1.5, "line-color": "#cbd5e1", "curve-style": "bezier" },
        },
      ],
      layout: { name: "cose", animate: false, padding: 30, nodeRepulsion: () => 9000 },
      userZoomingEnabled: false,
      userPanningEnabled: true,
    });
    return () => cy.destroy();
  }, [graph]);

  if (error) return <div className="alert error">{error}</div>;
  if (!stats) return <div className="empty">Loading dashboard metrics...</div>;

  const maxCat = Math.max(1, ...stats.entity_distribution.map((d) => d.count));

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Overview</span>
          <h1>Investigation Workspace Dashboard</h1>
          <p className="lede">
            Live database metrics, synthetic entity distributions, document processing status, and network preview.
          </p>
        </div>
        <div className="row">
          <Link className="btn ghost sm" to="/cases">
            <FolderKanban size={14} /> Manage Cases
          </Link>
          <Link className="btn sm" to="/documents">
            <FileUp size={14} /> Ingest Document
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid stats" style={{ marginBottom: 18 }}>
        <div className="card stat">
          <div className="k">Cases</div>
          <div className="v accent">{stats.cases}</div>
        </div>
        <div className="card stat">
          <div className="k">Uploaded Documents</div>
          <div className="v">{stats.documents}</div>
        </div>
        <div className="card stat">
          <div className="k">Graph Entities</div>
          <div className="v">{stats.entities}</div>
        </div>
        <div className="card stat">
          <div className="k">Extracted Mentions</div>
          <div className="v">{stats.extracted_entities}</div>
        </div>
        <div className="card stat">
          <div className="k">Reviewed Mentions</div>
          <div className="v ok">{stats.reviewed_entities}</div>
        </div>
        <div className="card stat">
          <div className="k">Graph Relationships</div>
          <div className="v">{stats.relationships}</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 18 }}>
        {/* Entity Category Distribution */}
        <div className="card">
          <h2>Entity Category Distribution</h2>
          {stats.entity_distribution.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>No entities in database.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {stats.entity_distribution.map((item) => (
                <div key={item.category}>
                  <div className="row" style={{ justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                    <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{item.category}</span>
                    <span className="mono">{item.count}</span>
                  </div>
                  <div className="metric-bar-wrap">
                    <div
                      className="metric-bar"
                      style={{
                        width: `${Math.round((item.count / maxCat) * 100)}%`,
                        background: CAT_COLORS[item.category] || "#2563eb",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Document Processing & Case Status */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h2>Document Processing Statistics</h2>
            <div className="grid stats" style={{ gap: 10 }}>
              <div style={{ background: "var(--surface-2)", padding: 10, borderRadius: 6 }}>
                <div className="muted" style={{ fontSize: 11 }}>Processed</div>
                <strong style={{ fontSize: 18, color: "var(--ok)" }}>{stats.document_stats.processed}</strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: 10, borderRadius: 6 }}>
                <div className="muted" style={{ fontSize: 11 }}>Pending</div>
                <strong style={{ fontSize: 18, color: "var(--warn)" }}>{stats.document_stats.pending}</strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: 10, borderRadius: 6 }}>
                <div className="muted" style={{ fontSize: 11 }}>Errors</div>
                <strong style={{ fontSize: 18, color: "var(--danger)" }}>{stats.document_stats.error}</strong>
              </div>
              <div style={{ background: "var(--surface-2)", padding: 10, borderRadius: 6 }}>
                <div className="muted" style={{ fontSize: 11 }}>Avg Time</div>
                <strong className="mono" style={{ fontSize: 16 }}>{stats.document_stats.avg_processing_time_ms} ms</strong>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>Case Status Distribution</h2>
            <div className="row" style={{ gap: 10 }}>
              {stats.case_status_distribution.map((c) => (
                <div key={c.status} className="evidence-item" style={{ flex: 1, minWidth: 110 }}>
                  <div className="muted" style={{ fontSize: 11, textTransform: "uppercase" }}>{c.status.replace("_", " ")}</div>
                  <strong style={{ fontSize: 20 }}>{c.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        {/* Graph Preview */}
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Network Graph Preview</h2>
            <Link className="btn ghost sm" to="/graph">
              <Network size={13} /> Open Full Graph <ArrowRight size={13} />
            </Link>
          </div>
          <div ref={previewEl} style={{ width: "100%", height: 290, background: "#fafcff", border: "1px solid var(--border)", borderRadius: 8 }} />
        </div>

        {/* Recent Activity */}
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Recent Activity</h2>
            <Link className="btn ghost sm" to="/audit">View All</Link>
          </div>
          {stats.recent_activity.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>No activity logged yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.recent_activity.map((act) => (
                <div key={act.id} className="evidence-item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ fontSize: 13 }}>
                    <strong>{act.action}</strong> <span className="muted">— {act.detail}</span>
                  </div>
                  <span className="mono muted" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
                    {act.username}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
