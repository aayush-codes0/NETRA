import { useEffect, useState } from "react";
import { api } from "../api";

type Payload = {
  visible_to: string;
  note: string;
  items: { id: number; username: string; action: string; detail: string; created_at: string }[];
};

export default function Audit() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [filterAction, setFilterAction] = useState("");

  useEffect(() => {
    api<Payload>("/api/audit")
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  const actions = Array.from(new Set(data?.items.map((i) => i.action) || [])).sort();

  const filteredItems = data?.items.filter((item) => {
    if (!filterAction) return true;
    return item.action === filterAction;
  });

  if (error) return <div className="empty error">{error}</div>;
  if (!data) return <div className="empty">Loading audit trail…</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Audit Logs</h1>
          <p className="lede">
            {data.note} Authenticated investigator actions are logged for supervisor review.
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
          <span className="chip accent">Operator: {data.visible_to}</span>
          <span className="muted" style={{ fontSize: 11 }}>
            {data.items.length} total recorded actions
          </span>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        <select value={filterAction} onChange={(e) => setFilterAction(e.target.value)}>
          <option value="">All actions ({data.items.length})</option>
          {actions.map((act) => (
            <option key={act} value={act}>
              {act} ({data.items.filter((i) => i.action === act).length})
            </option>
          ))}
        </select>
        {filterAction && (
          <button className="btn ghost sm" onClick={() => setFilterAction("")}>
            Reset filter
          </button>
        )}
      </div>

      {filteredItems && filteredItems.length === 0 ? (
        <div className="empty">No audit events match the selected action.</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 180 }}>Timestamp</th>
                <th style={{ width: 120 }}>User</th>
                <th style={{ width: 140 }}>Action</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems?.map((row) => (
                <tr key={row.id}>
                  <td className="mono muted" style={{ fontSize: 11 }}>
                    {row.created_at.replace("T", " ").slice(0, 19)}
                  </td>
                  <td>
                    <span style={{ fontWeight: 500 }}>{row.username}</span>
                  </td>
                  <td>
                    <span className="chip" style={{ fontSize: 10 }}>
                      {row.action}
                    </span>
                  </td>
                  <td className="mono muted" style={{ fontSize: 12 }}>
                    {row.detail}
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
