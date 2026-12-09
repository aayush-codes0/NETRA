import { useEffect, useState } from "react";
import { api } from "../api";

type Settings = {
  dataset_label: string;
  ai_provider: string;
  groq_model: string | null;
  graph_engine: string;
  database: string;
  integrity: string;
  user: { username: string; display_name: string; role: string };
};

export default function Settings() {
  const [data, setData] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadingSample, setLoadingSample] = useState(false);

  useEffect(() => {
    api<Settings>("/api/settings")
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  async function loadSampleData() {
    setLoadingSample(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{ created_cases: number }>("/api/ops/load-sample-dataset", { method: "POST" });
      setNotice(
        res.created_cases > 0
          ? `Loaded ${res.created_cases} synthetic academic cases.`
          : "All synthetic academic classroom datasets are already loaded."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample dataset");
    } finally {
      setLoadingSample(false);
    }
  }

  if (error) return <div className="empty error">{error}</div>;
  if (!data) return <div className="empty">Loading system parameters…</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>System &amp; Workspace Settings</h1>
          <p className="lede">
            Runtime configurations, AI provider details, graph algorithms, and active session context.
          </p>
        </div>
        <span className="chip accent">SIH 2026 PoC</span>
      </div>

      {notice && <div className="alert ok">{notice}</div>}

      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {/* User Session */}
        <div className="card">
          <h2>Active Operator Session</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Operator Name:</span>
              <strong>{data.user.display_name}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Username:</span>
              <span className="mono">{data.user.username}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Assigned Role:</span>
              <span className="chip accent">{data.user.role}</span>
            </div>
          </div>
        </div>

        {/* AI & Copilot Engine */}
        <div className="card">
          <h2>AI Intelligence Provider</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Active Provider:</span>
              <span className="chip gold">{data.ai_provider}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Model Spec:</span>
              <span className="mono">{data.groq_model || "Deterministic Graph Retrieval Fallback"}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Grounding Policy:</span>
              <span className="status-ok">Graph facts &amp; evidence first</span>
            </div>
          </div>
        </div>

        {/* Graph & Analytics Engine */}
        <div className="card">
          <h2>Network Analytics Engine</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Graph Engine:</span>
              <strong>{data.graph_engine}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Centrality Algorithms:</span>
              <span className="mono" style={{ fontSize: 11 }}>Degree, Betweenness, PageRank</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Community Detection:</span>
              <span className="mono" style={{ fontSize: 11 }}>Greedy Modularity</span>
            </div>
          </div>
        </div>

        {/* Storage & Cryptographic Integrity */}
        <div className="card">
          <h2>Storage &amp; Cryptography</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Storage Database:</span>
              <span className="mono">{data.database}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Integrity Scheme:</span>
              <span className="status-ok">{data.integrity}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Dataset Classification:</span>
              <span className="chip gold">{data.dataset_label}</span>
            </div>
          </div>
        </div>

        {/* Dataset Controls (Admin Only) */}
        {data.user.role === "admin" && (
          <div className="card" style={{ gridColumn: "1 / -1" }}>
            <h2>Dataset Administration</h2>
            <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
              <span className="muted" style={{ fontSize: 13 }}>
                Seed or restore the synthetic investigation classroom datasets.
              </span>
              <button className="btn" onClick={loadSampleData} disabled={loadingSample}>
                {loadingSample ? "Loading..." : "Load Synthetic Classroom Datasets"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
