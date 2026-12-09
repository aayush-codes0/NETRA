import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Edit2, FileText, Network, Save, X } from "lucide-react";
import { api } from "../api";

type CaseRow = { id: number; case_code: string; title: string };
type ExtractionRow = {
  id: string;
  document_id: string | null;
  document_name: string;
  case_id: number;
  case_code: string;
  text: string;
  normalized_text: string;
  category: string;
  source_snippet: string;
  extraction_method: string;
  review_status: string;
  corrected_text: string;
  corrected_category: string;
  saved_entity_id: string | null;
};

const CATEGORIES = ["person", "organization", "location", "date", "equipment", "identifier", "event", "transaction"];

export default function ExtractionReview() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [caseId, setCaseId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [docFilter, setDocFilter] = useState<string>("");
  const [rows, setRows] = useState<ExtractionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editCat, setEditCat] = useState("person");

  const [viewingDoc, setViewingDoc] = useState<{
    id: string;
    filename: string;
    file_type: string;
    raw_text: string;
    highlight: string;
  } | null>(null);
  const [docLoading, setDocLoading] = useState(false);

  useEffect(() => {
    api<CaseRow[]>("/api/cases")
      .then((c) => {
        setCases(c);
        if (c.length > 0 && !caseId) {
          setCaseId(String(c[0].id));
        }
      })
      .catch(() => {});
  }, []);

  function loadExtractions() {
    setLoading(true);
    const params = new URLSearchParams();
    if (caseId) params.set("case_id", caseId);
    if (statusFilter) params.set("review_status", statusFilter);
    api<ExtractionRow[]>(`/api/nlp/extractions?${params}`)
      .then(setRows)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadExtractions();
  }, [caseId, statusFilter]);

  async function updateStatus(id: string, review_status: string, corrected_text?: string, corrected_category?: string) {
    setError("");
    setNotice("");
    try {
      await api(`/api/nlp/extractions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ review_status, corrected_text, corrected_category }),
      });
      setEditingId(null);
      loadExtractions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update review status");
    }
  }

  async function saveToGraph() {
    if (!caseId) {
      setError("Select a specific case to save approved entities to its graph.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{ saved_entities: number; saved_relationships: number; message: string }>(
        "/api/nlp/extractions/save",
        {
          method: "POST",
          body: JSON.stringify({ case_id: Number(caseId) }),
        }
      );
      setNotice(res.message);
      loadExtractions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save to graph");
    } finally {
      setSaving(false);
    }
  }

  async function openSourceDocument(documentId: string, highlight: string) {
    setDocLoading(true);
    setError("");
    try {
      const doc = await api<{
        id: string;
        filename: string;
        file_type: string;
        raw_text: string;
      }>(`/api/documents/${documentId}`);
      setViewingDoc({
        id: doc.id,
        filename: doc.filename,
        file_type: doc.file_type,
        raw_text: doc.raw_text || "",
        highlight,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load source document");
    } finally {
      setDocLoading(false);
    }
  }

  function renderHighlightedText(text: string, highlight: string) {
    if (!highlight.trim()) return text;
    const escaped = highlight.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, idx) =>
      part.toLowerCase() === highlight.toLowerCase() ? (
        <mark key={idx} style={{ background: "#fef08a", color: "#111827", padding: "0 2px", borderRadius: 2 }}>
          {part}
        </mark>
      ) : (
        part
      )
    );
  }

  const docNames = Array.from(new Set(rows.map((r) => r.document_name))).sort();
  const filteredRows = docFilter ? rows.filter((r) => r.document_name === docFilter) : rows;
  const pendingFiltered = filteredRows.filter((r) => r.review_status === "pending");

  async function approveAllPending() {
    if (pendingFiltered.length === 0) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await Promise.all(
        pendingFiltered.map((r) =>
          api(`/api/nlp/extractions/${r.id}`, {
            method: "PATCH",
            body: JSON.stringify({ review_status: "approved" }),
          })
        )
      );
      setNotice(`Approved ${pendingFiltered.length} pending entities.`);
      loadExtractions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk approve failed");
    } finally {
      setSaving(false);
    }
  }

  const readyToSaveCount = filteredRows.filter(
    (r) => (r.review_status === "approved" || r.review_status === "corrected") && !r.saved_entity_id
  ).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Human-in-the-Loop Verification</span>
          <h1>Extraction Review</h1>
          <p className="lede">
            Approve, reject, or correct extracted entities before committing them to the case network graph.
          </p>
        </div>
        <div className="row">
          {caseId && (
            <Link className="btn ghost sm" to={`/graph?case_id=${caseId}`}>
              <Network size={14} /> View Case Graph
            </Link>
          )}
          {pendingFiltered.length > 0 && (
            <button className="btn ok sm" onClick={approveAllPending} disabled={saving}>
              <Check size={14} /> Approve All Pending ({pendingFiltered.length})
            </button>
          )}
          <button className="btn" onClick={saveToGraph} disabled={saving || !caseId || readyToSaveCount === 0}>
            <Save size={14} /> {saving ? "Saving..." : `Save Approved to Graph (${readyToSaveCount})`}
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      <div className="card" style={{ marginBottom: 16, padding: "12px 16px" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="row" style={{ gap: 10 }}>
            <select aria-label="Filter by case" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              <option value="">All Cases</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>{c.case_code} — {c.title}</option>
              ))}
            </select>
            <select aria-label="Filter by review status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="corrected">Corrected</option>
              <option value="rejected">Rejected</option>
            </select>
            <select aria-label="Filter by document" value={docFilter} onChange={(e) => setDocFilter(e.target.value)}>
              <option value="">All Documents</option>
              {docNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <span className="mono muted">{filteredRows.length} extracted mentions</span>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {loading ? (
          <div className="empty" style={{ border: "none" }}>Loading extracted entities...</div>
        ) : filteredRows.length === 0 ? (
          <div className="empty" style={{ border: "none" }}>
            No extracted entities found. Upload and process a document in <Link to="/documents" style={{ color: "var(--blue-600)", textDecoration: "underline" }}>Document Ingestion</Link> or run <Link to="/nlp" style={{ color: "var(--blue-600)", textDecoration: "underline" }}>NLP Extraction</Link>.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Extracted Entity</th>
                  <th>Category</th>
                  <th>Source Document</th>
                  <th>Source Context</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => {
                  const isEditing = editingId === r.id;
                  const displayName = r.corrected_text || r.normalized_text || r.text;
                  const displayCat = r.corrected_category || r.category;
                  return (
                    <tr key={r.id}>
                      <td>
                        {isEditing ? (
                          <input value={editText} onChange={(e) => setEditText(e.target.value)} style={{ width: 170, minHeight: 30 }} />
                        ) : (
                          <div>
                            <strong>{displayName}</strong>
                            {r.saved_entity_id && <span className="chip ok" style={{ marginLeft: 6, fontSize: 10 }}>In Graph</span>}
                          </div>
                        )}
                      </td>
                      <td>
                        {isEditing ? (
                          <select value={editCat} onChange={(e) => setEditCat(e.target.value)} style={{ minHeight: 30 }}>
                            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        ) : (
                          <span className="chip accent">{displayCat}</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: 12, fontWeight: 500 }}>{r.document_name}</div>
                        <div className="row" style={{ gap: 6, marginTop: 2 }}>
                          <span className="mono muted" style={{ fontSize: 11 }}>{r.case_code}</span>
                          {r.document_id && (
                            <button
                              type="button"
                              className="btn ghost sm"
                              style={{ padding: "2px 6px", fontSize: 11, minHeight: 22 }}
                              disabled={docLoading}
                              onClick={() => openSourceDocument(r.document_id!, r.text || displayName)}
                            >
                              <FileText size={11} /> View Doc
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="muted" style={{ fontSize: 12, maxWidth: 280 }}>{r.source_snippet}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{r.extraction_method}</td>
                      <td>
                        <span className={`chip ${r.review_status === "approved" || r.review_status === "corrected" ? "ok" : r.review_status === "rejected" ? "danger" : "gold"}`}>
                          {r.review_status}
                        </span>
                      </td>
                      <td>
                        {isEditing ? (
                          <div className="row" style={{ gap: 4 }}>
                            <button className="btn ok sm" onClick={() => updateStatus(r.id, "corrected", editText, editCat)}>Save</button>
                            <button className="btn ghost sm" onClick={() => setEditingId(null)}>Cancel</button>
                          </div>
                        ) : (
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              className="btn ok sm"
                              title="Approve"
                              onClick={() => updateStatus(r.id, "approved")}
                              disabled={r.review_status === "approved"}
                            >
                              <Check size={13} />
                            </button>
                            <button
                              className="btn ghost sm"
                              title="Correct"
                              onClick={() => {
                                setEditingId(r.id);
                                setEditText(displayName);
                                setEditCat(displayCat);
                              }}
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              className="btn danger sm"
                              title="Reject"
                              onClick={() => updateStatus(r.id, "rejected")}
                              disabled={r.review_status === "rejected"}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {viewingDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Source document ${viewingDoc.filename}`}
          onClick={() => setViewingDoc(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            zIndex: 1000,
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(780px, 96vw)",
              maxHeight: "82vh",
              display: "flex",
              flexDirection: "column",
              gap: 12,
              margin: 0,
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <FileText size={16} />
                  <strong style={{ fontSize: 15 }}>{viewingDoc.filename}</strong>
                  <span className="chip">{viewingDoc.file_type}</span>
                </div>
                {viewingDoc.highlight && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    Highlighting mentions of: <strong className="mono">{viewingDoc.highlight}</strong>
                  </div>
                )}
              </div>
              <button type="button" className="btn ghost sm" onClick={() => setViewingDoc(null)}>
                <X size={14} /> Close
              </button>
            </div>
            <div
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: 14,
                overflowY: "auto",
                whiteSpace: "pre-wrap",
                fontFamily: "var(--font-mono, monospace)",
                fontSize: 12.5,
                lineHeight: 1.6,
              }}
            >
              {viewingDoc.raw_text
                ? renderHighlightedText(viewingDoc.raw_text, viewingDoc.highlight)
                : "No text content available for this document."}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
