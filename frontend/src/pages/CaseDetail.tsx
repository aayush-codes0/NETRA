import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

type Detail = {
  id: number;
  case_code: string;
  title: string;
  summary: string;
  status: string;
  opened_at: string;
  dataset_label: string;
  entities: { id: string; name: string; entity_type: string }[];
  events: { id: string; title: string; description: string; occurred_on: string; location_label: string }[];
  relationships: { id: string; source_id: string; target_id: string; rel_type: string }[];
  evidence: { id: string; title: string; source_ref: string }[];
  documents?: { id: string; filename: string; file_type: string; processing_status: string; created_at: string }[];
};

const TYPE_COLOR: Record<string, string> = {
  person: "#8fb7c9",
  organization: "#3d8f8a",
  location: "#c4a35a",
  event: "#9b8ec4",
  transaction: "#c48a6a",
  case: "#6a8cc4",
};

export default function CaseDetail() {
  const { id } = useParams();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Detail>(`/api/cases/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <div className="empty error">{error}</div>;
  if (!data) return <div className="empty">Loading case file…</div>;

  return (
    <div>
      <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
        <Link to="/cases">← Cases</Link>
      </p>

      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <span className="mono chip accent" style={{ fontSize: 12, padding: "4px 10px" }}>
              {data.case_code}
            </span>
            <span className="chip">{data.status}</span>
          </div>
          <h1 style={{ margin: "4px 0" }}>{data.title}</h1>
          <p className="lede" style={{ marginBottom: 0 }}>{data.summary}</p>
        </div>
        <span className="chip gold" style={{ alignSelf: "flex-start" }}>
          {data.dataset_label}
        </span>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <Link className="btn sm" to={`/graph?case_id=${data.id}`}>View Case Network Graph</Link>
        <Link className="btn ghost sm" to="/documents">Upload Document</Link>
      </div>

      <div className="grid stats" style={{ marginTop: 16 }}>
        <div className="card stat">
          <div className="k">Associated Entities</div>
          <div className="v">{data.entities.length}</div>
        </div>
        <div className="card stat">
          <div className="k">Timeline Events</div>
          <div className="v">{data.events.length}</div>
        </div>
        <div className="card stat">
          <div className="k">Relationships</div>
          <div className="v">{data.relationships?.length ?? 0}</div>
        </div>
        <div className="card stat">
          <div className="k">Evidence Items</div>
          <div className="v gold">{data.evidence.length}</div>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 14, gap: 14 }}>
        {/* Associated Entities */}
        <div className="card">
          <h2>Associated Entities ({data.entities.length})</h2>
          {data.entities.length === 0 ? (
            <p className="muted">No entities linked directly to this case.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {data.entities.map((ent) => (
                <div className="evidence-item" key={ent.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: TYPE_COLOR[ent.entity_type] || "#8ea0b3",
                        flexShrink: 0,
                      }}
                    />
                    <Link to={`/entities/${ent.id}`} style={{ fontWeight: 500 }}>
                      {ent.name}
                    </Link>
                  </div>
                  <span className="chip" style={{ fontSize: 10 }}>
                    {ent.entity_type}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Timeline Events */}
        <div className="card">
          <h2>Timeline Events ({data.events.length})</h2>
          {data.events.length === 0 ? (
            <p className="muted">No dated events on this case file.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.events.map((ev) => (
                <div key={ev.id} style={{ paddingLeft: 12, borderLeft: "2px solid var(--accent)", position: "relative" }}>
                  <div className="mono muted" style={{ fontSize: 11 }}>
                    {ev.occurred_on} {ev.location_label ? `· ${ev.location_label}` : ""}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginTop: 2 }}>{ev.title}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{ev.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Evidence */}
      <div className="card" style={{ marginTop: 14 }}>
        <h2>Evidence Records ({data.evidence.length})</h2>
        {data.evidence.length === 0 ? (
          <p className="muted">No evidence records associated with this case.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 10 }}>
            {data.evidence.map((ev) => (
              <div className="evidence-item" key={ev.id} style={{ border: "1px solid var(--line)", borderRadius: 6, padding: 10 }}>
                <Link to={`/evidence/${ev.id}`} style={{ fontWeight: 500 }}>
                  {ev.title}
                </Link>
                <div className="mono muted" style={{ fontSize: 11, marginTop: 4 }}>
                  {ev.source_ref}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Case Documents */}
      <div className="card" style={{ marginTop: 14 }}>
        <h2>Uploaded Documents ({data.documents?.length ?? 0})</h2>
        {!data.documents || data.documents.length === 0 ? (
          <p className="muted">No documents uploaded to this case yet.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
            {data.documents.map((doc) => (
              <div className="evidence-item" key={doc.id}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{doc.filename}</div>
                <div className="row" style={{ justifyContent: "space-between", marginTop: 6 }}>
                  <span className="chip">{doc.file_type}</span>
                  <span className={`chip ${doc.processing_status === "processed" ? "ok" : "gold"}`}>
                    {doc.processing_status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
