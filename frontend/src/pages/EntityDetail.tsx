import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

type Detail = {
  entity: {
    id: string;
    name: string;
    entity_type: string;
    community: string;
    summary: string;
    location_label: string;
    case_id: number | null;
  };
  metrics: {
    degree?: number;
    betweenness?: number;
    pagerank?: number;
    detected_community?: string;
    explanations?: Record<string, string>;
  };
  relationships: {
    id: string;
    source_id: string;
    target_id: string;
    rel_type: string;
    description: string;
    occurred_on?: string;
  }[];
  neighbors: { id: string; name: string; entity_type: string }[];
  evidence: { id: string; title: string; source_ref: string }[];
  cases?: { id: number; case_code: string; title: string; status: string; opened_at: string }[];
  events?: { id: string; title: string; description: string; occurred_on: string; location_label: string; case_id: number | null }[];
};

function MetricBar({ value, max, label, explanation }: {
  value: number;
  max: number;
  label: string;
  explanation?: string;
}) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="card stat">
      <div className="k">{label}</div>
      <div className="v">{value}</div>
      <div className="metric-bar-wrap">
        <div className="metric-bar" style={{ width: `${pct}%` }} />
      </div>
      {explanation && (
        <p className="muted" style={{ fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>
          {explanation}
        </p>
      )}
    </div>
  );
}

const TYPE_COLOR: Record<string, string> = {
  person: "#8fb7c9",
  organization: "#3d8f8a",
  location: "#c4a35a",
  event: "#9b8ec4",
  transaction: "#c48a6a",
  case: "#6a8cc4",
};

export default function EntityDetail() {
  const { id } = useParams();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Detail>(`/api/entities/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <div className="empty error">{error}</div>;
  if (!data) return <div className="empty">Loading entity intelligence…</div>;

  const e = data.entity;
  const m = data.metrics;

  // Relative scale — use the highest among this entity's own metrics for bar scaling
  const maxBetweenness = m.betweenness ?? 0;
  const maxPagerank = m.pagerank ?? 0;
  const maxDegree = m.degree ?? 0;

  const typeColor = TYPE_COLOR[e.entity_type] || "#8ea0b3";

  return (
    <div>
      <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
        <Link to="/entities">← Entities</Link>
      </p>

      {/* Header */}
      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                background: typeColor,
                flexShrink: 0,
              }}
            />
            <h1 style={{ margin: 0 }}>{e.name}</h1>
          </div>
          {e.summary && <p className="lede" style={{ marginBottom: 0 }}>{e.summary}</p>}
        </div>
        <div className="row" style={{ alignSelf: "flex-start", gap: 8 }}>
          <span className="chip">{e.entity_type}</span>
          {e.community && <span className="chip">{e.community}</span>}
          {e.location_label && <span className="chip">{e.location_label}</span>}
          <Link className="btn" to={`/graph?focus=${e.id}`}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M4 4.5L6.3 6.5M11.7 6.5L14 4.5M4 11.5l2.3-2M11.7 9.5L14 11.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
              <circle cx="2.5" cy="3.5" r="1.5" stroke="currentColor" strokeWidth="1.3"/>
              <circle cx="13.5" cy="3.5" r="1.5" stroke="currentColor" strokeWidth="1.3"/>
              <circle cx="2.5" cy="12.5" r="1.5" stroke="currentColor" strokeWidth="1.3"/>
              <circle cx="13.5" cy="12.5" r="1.5" stroke="currentColor" strokeWidth="1.3"/>
            </svg>
            Open in graph
          </Link>
          <Link className="btn ghost" to={`/copilot?q=${encodeURIComponent(`Show the strongest connections around ${e.name}`)}`}>
            Ask copilot
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid stats" style={{ marginTop: 16 }}>
        <MetricBar
          label="Degree centrality"
          value={m.degree ?? 0}
          max={1}
          explanation={m.explanations?.degree}
        />
        <MetricBar
          label="Betweenness"
          value={m.betweenness ?? 0}
          max={Math.max(maxBetweenness, 0.001)}
          explanation={m.explanations?.betweenness}
        />
        <MetricBar
          label="PageRank"
          value={m.pagerank ?? 0}
          max={Math.max(maxPagerank, 0.001)}
          explanation={m.explanations?.pagerank}
        />
        <div className="card stat">
          <div className="k">Direct associates</div>
          <div className="v">{data.neighbors.length}</div>
          {m.detected_community && (
            <div className="chip accent" style={{ marginTop: 10, fontSize: 10 }}>
              {m.detected_community}
            </div>
          )}
        </div>
      </div>

      {/* Associates + Relationships + Evidence */}
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 14, gap: 14 }}>
        {/* Relationships */}
        <div className="card">
          <h2>Relationships ({data.relationships.length})</h2>
          {data.relationships.length === 0 ? (
            <p className="muted">No relationships recorded.</p>
          ) : (
            data.relationships.map((rel) => {
              const isSource = rel.source_id === e.id;
              const otherId = isSource ? rel.target_id : rel.source_id;
              const other = data.neighbors.find((n) => n.id === otherId);
              return (
                <div className="evidence-item" key={rel.id}>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="chip">{rel.rel_type}</span>
                    {rel.occurred_on && (
                      <span className="mono muted" style={{ fontSize: 11 }}>
                        {rel.occurred_on}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3 }}>{rel.description}</div>
                  {other && (
                    <Link to={`/entities/${other.id}`} className="muted" style={{ fontSize: 12 }}>
                      {isSource ? "→" : "←"} {other.name}
                    </Link>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Direct associates */}
          <div className="card">
            <h2>Associated entities ({data.neighbors.length})</h2>
            {data.neighbors.length === 0 ? (
              <p className="muted">No direct associates in the graph.</p>
            ) : (
              data.neighbors.map((n) => (
                <div className="evidence-item" key={n.id}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: TYPE_COLOR[n.entity_type] || "#8ea0b3",
                        flexShrink: 0,
                      }}
                    />
                    <Link to={`/entities/${n.id}`} style={{ fontWeight: 500 }}>
                      {n.name}
                    </Link>
                    <span className="chip" style={{ marginLeft: "auto" }}>
                      {n.entity_type}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Cases Involved In */}
          <div className="card">
            <h2>Cases involved in ({data.cases?.length ?? 0})</h2>
            {!data.cases || data.cases.length === 0 ? (
              <p className="muted">No linked cases found.</p>
            ) : (
              data.cases.map((c) => (
                <div className="evidence-item" key={c.id}>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Link to={`/cases/${c.id}`} style={{ fontWeight: 600 }}>
                      {c.case_code} — {c.title}
                    </Link>
                    <span className="chip">{c.status}</span>
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 6 }}>
                    <Link className="btn ghost sm" to={`/cases/${c.id}`}>Open Case</Link>
                    <Link className="btn ghost sm" to={`/graph?case_id=${c.id}`}>Case Graph</Link>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Timeline Events */}
          {data.events && data.events.length > 0 && (
            <div className="card">
              <h2>Timeline events ({data.events.length})</h2>
              {data.events.map((evt) => (
                <div className="evidence-item" key={evt.id}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <strong>{evt.title}</strong>
                    <span className="mono muted" style={{ fontSize: 11 }}>{evt.occurred_on}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{evt.description}</div>
                </div>
              ))}
            </div>
          )}

          {/* Evidence */}
          <div className="card">
            <h2>Evidence records ({data.evidence.length})</h2>
            {data.evidence.length === 0 ? (
              <p className="muted">No evidence records name this entity.</p>
            ) : (
              data.evidence.map((ev) => (
                <div className="evidence-item" key={ev.id}>
                  <Link to={`/evidence/${ev.id}`} style={{ fontWeight: 500 }}>
                    {ev.title}
                  </Link>
                  <div className="mono muted">{ev.source_ref}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
