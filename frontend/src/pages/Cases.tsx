import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Edit2, Network, Plus, Trash2 } from "lucide-react";
import { api, getSessionUser } from "../api";

type CaseRow = {
  id: number;
  case_code: string;
  title: string;
  summary: string;
  status: string;
  opened_at: string;
  dataset_label?: string;
  entity_count?: number;
  document_count?: number;
  relationship_count?: number;
};

const STATUS_BADGE: Record<string, string> = {
  open: "accent",
  in_review: "gold",
  closed: "ok",
  archived: "",
};

export default function Cases() {
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newStatus, setNewStatus] = useState("open");
  const [busy, setBusy] = useState(false);

  // Edit modal/inline
  const [editing, setEditing] = useState<CaseRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editStatus, setEditStatus] = useState("open");

  function loadCases() {
    api<CaseRow[]>("/api/cases")
      .then(setRows)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadCases();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await api<CaseRow>("/api/cases", {
        method: "POST",
        body: JSON.stringify({
          case_code: newCode.trim() || null,
          title: newTitle.trim(),
          summary: newSummary.trim(),
          status: newStatus,
        }),
      });
      setNotice(`Created case ${created.case_code}.`);
      setNewCode("");
      setNewTitle("");
      setNewSummary("");
      setNewStatus("open");
      setShowCreate(false);
      loadCases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create case");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(row: CaseRow) {
    setEditing(row);
    setEditTitle(row.title);
    setEditSummary(row.summary);
    setEditStatus(row.status);
    setError("");
  }

  async function onSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/cases/${editing.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: editTitle.trim(),
          summary: editSummary.trim(),
          status: editStatus,
        }),
      });
      setNotice(`Updated case ${editing.case_code}.`);
      setEditing(null);
      loadCases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update case");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(row: CaseRow) {
    if (!window.confirm(`Delete case ${row.case_code} ("${row.title}") and all its associated records?`)) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await api(`/api/cases/${row.id}`, { method: "DELETE" });
      setNotice(`Deleted case ${row.case_code}.`);
      loadCases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete case");
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Case Management</span>
          <h1>Investigation Cases</h1>
          <p className="lede">
            Create, edit, filter, and manage isolated synthetic case files so documents and entities never mix across cases.
          </p>
        </div>
        <button className="btn" onClick={() => setShowCreate((v) => !v)}>
          <Plus size={15} /> {showCreate ? "Cancel" : "New Case"}
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      {showCreate && (
        <form className="card" onSubmit={onCreate} style={{ marginBottom: 18 }}>
          <h2>Create New Case</h2>
          <div className="grid-2" style={{ marginBottom: 12 }}>
            <label className="field">
              Case Title *
              <input
                required
                placeholder="e.g., Missing Spectrometer — Chemistry Lab"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </label>
            <div className="grid-2">
              <label className="field">
                Case Code (optional)
                <input
                  placeholder="Auto-generated if blank"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                />
              </label>
              <label className="field">
                Initial Status
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                  <option value="open">Open</option>
                  <option value="in_review">In Review</option>
                  <option value="closed">Closed</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
            </div>
          </div>
          <label className="field" style={{ marginBottom: 12 }}>
            Description / Scenario Summary
            <textarea
              placeholder="Describe the synthetic academic scenario..."
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
            />
          </label>
          <div className="row">
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create Case"}
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form className="card" onSubmit={onSaveEdit} style={{ marginBottom: 18, borderColor: "var(--blue-500)" }}>
          <h2>Edit Case: {editing.case_code}</h2>
          <div className="grid-2" style={{ marginBottom: 12 }}>
            <label className="field">
              Case Title *
              <input required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </label>
            <label className="field">
              Case Status
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <label className="field" style={{ marginBottom: 12 }}>
            Description
            <textarea value={editSummary} onChange={(e) => setEditSummary(e.target.value)} />
          </label>
          <div className="row">
            <button className="btn" type="submit" disabled={busy}>Save Changes</button>
            <button className="btn ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      {!rows ? (
        <div className="empty">Loading cases...</div>
      ) : rows.length === 0 ? (
        <div className="empty">No cases in this workspace. Click "New Case" to create one.</div>
      ) : (
        <div className="grid-3">
          {rows.map((row) => (
            <div className="card" key={row.id} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="mono" style={{ color: "var(--blue-600)", fontWeight: 600 }}>
                  {row.case_code}
                </span>
                <span className={`chip ${STATUS_BADGE[row.status] || ""}`}>
                  {row.status.replace("_", " ")}
                </span>
              </div>
              <Link to={`/cases/${row.id}`} style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>
                {row.title}
              </Link>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: 0, flex: 1 }}>
                {row.summary || "No summary provided."}
              </p>
              <div className="row" style={{ gap: 12, fontSize: 12, color: "var(--muted)", paddingTop: 6 }}>
                <span><strong>{row.entity_count ?? 0}</strong> Entities</span>
                <span><strong>{row.document_count ?? 0}</strong> Docs</span>
                <span><strong>{row.relationship_count ?? 0}</strong> Links</span>
              </div>
              <div className="row" style={{ justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                <div className="row" style={{ gap: 6 }}>
                  <Link className="btn ghost sm" to={`/cases/${row.id}`}>Details</Link>
                  <Link className="btn ghost sm" to={`/graph?case_id=${row.id}`} title="View Case Graph">
                    <Network size={13} /> Graph
                  </Link>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn ghost sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.case_code}`}>
                    <Edit2 size={13} />
                  </button>
                  {(getSessionUser()?.role === "supervisor" || getSessionUser()?.role === "admin") && (
                    <button className="btn ghost sm" onClick={() => onDelete(row)} aria-label={`Delete ${row.case_code}`} style={{ color: "var(--danger)" }}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
