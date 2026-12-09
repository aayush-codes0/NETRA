import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

type Entity = {
  id: string;
  name: string;
  entity_type: string;
  community: string;
  summary: string;
  location_label: string;
};

const TYPE_COLOR: Record<string, string> = {
  person: "#8fb7c9",
  organization: "#3d8f8a",
  location: "#c4a35a",
  event: "#9b8ec4",
  transaction: "#c48a6a",
  case: "#6a8cc4",
};

type ExploreResult = {
  cases: { id: number; case_code: string; title: string; status: string; opened_at: string }[];
  entities: { id: string; name: string; entity_type: string; case_id: number | null; case_code: string | null }[];
  relationships: { id: string; source_id: string; source_name: string; target_id: string; target_name: string; rel_type: string; occurred_on: string; case_id: number | null; case_code: string | null }[];
  events: { id: string; title: string; occurred_on: string; location_label: string; case_id: number | null; case_code: string | null }[];
  evidence: { id: string; title: string; source_ref: string; recorded_at: string; case_id: number | null; case_code: string | null }[];
};

const TYPES = ["person", "organization", "location", "equipment", "identifier", "event", "transaction", "case"];

export default function Entities() {
  const [q, setQ] = useState("");
  const [entityType, setEntityType] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [sinceDate, setSinceDate] = useState("");
  const [untilDate, setUntilDate] = useState("");
  const [explore, setExplore] = useState<ExploreResult | null>(null);
  const [exploring, setExploring] = useState(false);
  const [rows, setRows] = useState<Entity[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (entityType) params.set("entity_type", entityType);
    api<Entity[]>(`/api/entities?${params.toString()}`)
      .then(setRows)
      .catch((err) => setError(err.message));
  }, [q, entityType]);

  useEffect(() => {
    const hasFilter = Boolean(selectedEntityId || dateFilter || sinceDate || untilDate);
    if (!hasFilter) {
      setExplore(null);
      return;
    }
    setExploring(true);
    const params = new URLSearchParams();
    if (selectedEntityId) params.set("entity_id", selectedEntityId);
    if (dateFilter) params.set("date", dateFilter);
    if (sinceDate) params.set("since", sinceDate);
    if (untilDate) params.set("until", untilDate);
    api<ExploreResult>(`/api/explore?${params.toString()}`)
      .then(setExplore)
      .catch((err) => setError(err.message))
      .finally(() => setExploring(false));
  }, [selectedEntityId, dateFilter, sinceDate, untilDate]);

  const counts = TYPES.reduce<Record<string, number>>((acc, t) => {
    acc[t] = rows?.filter((r) => r.entity_type === t).length ?? 0;
    return acc;
  }, {});

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Entities</h1>
          <p className="lede">
            People, organizations, locations, events, transactions in the investigation graph.
          </p>
        </div>
        {rows && (
          <span className="chip" style={{ alignSelf: "flex-start" }}>
            {rows.length} entities
          </span>
        )}
      </div>

      {/* Type filter pills */}
      <div className="row" style={{ marginBottom: 14, gap: 6 }}>
        <button
          className={`chip${!entityType ? " accent" : ""}`}
          style={{ cursor: "pointer", background: "none", border: "1px solid var(--line)" }}
          onClick={() => setEntityType("")}
        >
          All {rows ? `(${rows.length})` : ""}
        </button>
        {TYPES.map((t) => (
          <button
            key={t}
            className={`chip${entityType === t ? " accent" : ""}`}
            style={{
              cursor: "pointer",
              background: "none",
              border: `1px solid ${entityType === t ? "var(--accent)" : "var(--line)"}`,
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}
            onClick={() => setEntityType(entityType === t ? "" : t)}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: TYPE_COLOR[t],
                display: "inline-block",
              }}
            />
            {t} {rows ? `(${counts[t]})` : ""}
          </button>
        ))}
      </div>

      {/* Cross-Case & Date Explorer */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Cross-Case &amp; Date Explorer</h2>
            <p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
              Select a person/entity or filter by date to inspect all involved cases, events, relationships, and evidence.
            </p>
          </div>
          {(selectedEntityId || dateFilter || sinceDate || untilDate) && (
            <button
              className="btn ghost sm"
              onClick={() => {
                setSelectedEntityId("");
                setDateFilter("");
                setSinceDate("");
                setUntilDate("");
              }}
            >
              Reset Explorer
            </button>
          )}
        </div>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          <label className="field" style={{ minWidth: 220 }}>
            Person / Entity
            <select value={selectedEntityId} onChange={(e) => setSelectedEntityId(e.target.value)}>
              <option value="">-- Any entity --</option>
              {(rows || []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.entity_type})
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Exact Date
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
          </label>
          <label className="field">
            From Date
            <input type="date" value={sinceDate} onChange={(e) => setSinceDate(e.target.value)} />
          </label>
          <label className="field">
            To Date
            <input type="date" value={untilDate} onChange={(e) => setUntilDate(e.target.value)} />
          </label>
        </div>

        {exploring && <div className="muted" style={{ marginTop: 12, fontSize: 12 }}>Searching cross-case records…</div>}
        {explore && !exploring && (
          <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 6 }}>
              <div className="mono muted" style={{ fontSize: 11, marginBottom: 6 }}>
                CASES INVOLVED ({explore.cases.length})
              </div>
              {explore.cases.length === 0 ? (
                <div className="muted" style={{ fontSize: 12 }}>No matching cases.</div>
              ) : (
                explore.cases.map((c) => (
                  <div key={c.id} style={{ marginBottom: 8, fontSize: 12 }}>
                    <Link to={`/cases/${c.id}`} style={{ fontWeight: 600 }}>
                      {c.case_code}
                    </Link>{" "}
                    <span className="muted">— {c.title}</span>
                  </div>
                ))
              )}
            </div>

            <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 6 }}>
              <div className="mono muted" style={{ fontSize: 11, marginBottom: 6 }}>
                RELATIONSHIPS ({explore.relationships.length})
              </div>
              {explore.relationships.length === 0 ? (
                <div className="muted" style={{ fontSize: 12 }}>No matching relationships.</div>
              ) : (
                explore.relationships.slice(0, 8).map((r) => (
                  <div key={r.id} style={{ marginBottom: 6, fontSize: 12 }}>
                    <strong>{r.source_name}</strong> → <strong>{r.target_name}</strong>{" "}
                    <span className="chip" style={{ fontSize: 10 }}>{r.rel_type}</span>
                    {r.occurred_on && <span className="mono muted" style={{ fontSize: 10, marginLeft: 4 }}>{r.occurred_on}</span>}
                  </div>
                ))
              )}
            </div>

            <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 6 }}>
              <div className="mono muted" style={{ fontSize: 11, marginBottom: 6 }}>
                EVENTS &amp; EVIDENCE ({explore.events.length + explore.evidence.length})
              </div>
              {explore.events.length === 0 && explore.evidence.length === 0 ? (
                <div className="muted" style={{ fontSize: 12 }}>No matching events or evidence.</div>
              ) : (
                <>
                  {explore.events.slice(0, 4).map((evt) => (
                    <div key={evt.id} style={{ marginBottom: 6, fontSize: 12 }}>
                      <strong>{evt.title}</strong>{" "}
                      <span className="mono muted" style={{ fontSize: 10 }}>{evt.occurred_on}</span>
                    </div>
                  ))}
                  {explore.evidence.slice(0, 4).map((ev) => (
                    <div key={ev.id} style={{ marginBottom: 6, fontSize: 12 }}>
                      <Link to={`/evidence/${ev.id}`}>{ev.title}</Link>{" "}
                      <span className="mono muted" style={{ fontSize: 10 }}>{ev.recorded_at}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="row" style={{ marginBottom: 16 }}>
        <input
          placeholder="Search by name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ minWidth: 240 }}
        />
        {q && (
          <button className="btn ghost sm" onClick={() => setQ("")}>
            Clear
          </button>
        )}
      </div>

      {error && <div className="empty error">{error}</div>}
      {!rows && <div className="empty">Loading entities…</div>}
      {rows && !rows.length && (
        <div className="empty">No entities match the current filters.</div>
      )}

      {rows && rows.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Community</th>
                <th>Location</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: TYPE_COLOR[row.entity_type] || "#8ea0b3",
                          flexShrink: 0,
                        }}
                      />
                      <Link to={`/entities/${row.id}`} style={{ fontWeight: 500 }}>
                        {row.name}
                      </Link>
                    </div>
                    {row.summary && (
                      <div className="muted" style={{ fontSize: 11, marginTop: 2, paddingLeft: 16 }}>
                        {row.summary.slice(0, 80)}{row.summary.length > 80 ? "…" : ""}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="chip">{row.entity_type}</span>
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>
                    {row.community}
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>
                    {row.location_label}
                  </td>
                  <td>
                    <Link
                      to={`/graph?focus=${row.id}`}
                      className="muted"
                      style={{ fontSize: 12 }}
                    >
                      Graph
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
