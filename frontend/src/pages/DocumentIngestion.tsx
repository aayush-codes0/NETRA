import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cpu, Download, FileText, Trash2, Upload } from "lucide-react";
import { api, apiForm, getSessionUser } from "../api";

type CaseRow = { id: number; case_code: string; title: string };
type DocRow = {
  id: string;
  case_id: number;
  case_code: string;
  case_title: string;
  filename: string;
  file_type: string;
  file_size: number;
  upload_status: string;
  processing_status: string;
  error_message: string;
  processing_time_ms: number;
  extracted_count: number;
  text_preview: string;
  created_at: string;
};
type SampleFile = { filename: string; size: number; file_type: string };

export default function DocumentIngestion() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [samples, setSamples] = useState<SampleFile[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const [filterCaseId, setFilterCaseId] = useState<string>("");

  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [textTitle, setTextTitle] = useState("");
  const [rawText, setRawText] = useState("");

  const [busy, setBusy] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activePreview, setActivePreview] = useState<DocRow | null>(null);

  function loadAll() {
    Promise.all([
      api<CaseRow[]>("/api/cases"),
      api<DocRow[]>(filterCaseId ? `/api/documents?case_id=${filterCaseId}` : "/api/documents"),
      api<SampleFile[]>("/api/documents/samples"),
    ])
      .then(([c, d, s]) => {
        setCases(c);
        setDocs(d);
        setSamples(s);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadAll();
  }, [filterCaseId]);

  async function onUploadFile(e: FormEvent) {
    e.preventDefault();
    if (!selectedCaseId) {
      setError("Please select a case before uploading.");
      return;
    }
    if (!file) {
      setError("Please select a file (TXT, PDF, CSV, DOCX, or JSON).");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("case_id", selectedCaseId);
      fd.append("file", file);
      const uploaded = await apiForm<DocRow>("/api/documents/upload", fd);
      setNotice(`Uploaded "${uploaded.filename}" (${uploaded.file_type.toUpperCase()}). Ready for NLP processing.`);
      setFile(null);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitText(e: FormEvent) {
    e.preventDefault();
    if (!selectedCaseId) {
      setError("Please select a case first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await api<DocRow>("/api/documents/text", {
        method: "POST",
        body: JSON.stringify({
          case_id: Number(selectedCaseId),
          title: textTitle.trim() || "direct_input.txt",
          raw_text: rawText.trim(),
        }),
      });
      setNotice(`Saved direct text "${created.filename}".`);
      setTextTitle("");
      setRawText("");
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save text");
    } finally {
      setBusy(false);
    }
  }

  async function onProcess(docId: string) {
    setProcessingId(docId);
    setError("");
    setNotice("");
    try {
      const res = await api<{ extracted_entities: unknown[]; processing_time_ms: number }>(`/api/documents/${docId}/process`, {
        method: "POST",
      });
      setNotice(`Processed document in ${res.processing_time_ms} ms: extracted ${res.extracted_entities.length} candidate entities.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed");
    } finally {
      setProcessingId(null);
    }
  }

  async function onDelete(doc: DocRow) {
    if (!window.confirm(`Delete document "${doc.filename}" and its extracted mentions?`)) return;
    setError("");
    try {
      await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      if (activePreview?.id === doc.id) setActivePreview(null);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Document Ingestion</span>
          <h1>Synthetic Document Ingestion</h1>
          <p className="lede">
            Upload TXT, selectable-text PDF, CSV, DOCX, or JSON files—or paste text directly—and associate them with a case.
          </p>
        </div>
        <Link className="btn ghost sm" to="/review">Go to Extraction Review →</Link>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      <div className="grid-2" style={{ marginBottom: 18 }}>
        {/* Upload / Direct Text Card */}
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
            <h2 style={{ margin: 0 }}>Ingest Document</h2>
            <div className="row" style={{ gap: 6 }}>
              <button className={`btn sm ${mode === "file" ? "" : "ghost"}`} type="button" onClick={() => setMode("file")}>
                <Upload size={13} /> File Upload
              </button>
              <button className={`btn sm ${mode === "text" ? "" : "ghost"}`} type="button" onClick={() => setMode("text")}>
                <FileText size={13} /> Direct Text
              </button>
            </div>
          </div>

          <label className="field" style={{ marginBottom: 12 }}>
            Target Case *
            <select value={selectedCaseId} onChange={(e) => setSelectedCaseId(e.target.value)} required>
              <option value="">-- Select a case --</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_code} — {c.title}
                </option>
              ))}
            </select>
          </label>

          {mode === "file" ? (
            <form onSubmit={onUploadFile} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="field">
                Select File (TXT, PDF, CSV, DOCX, JSON — max 5 MB)
                <input
                  type="file"
                  accept=".txt,.pdf,.csv,.docx,.json"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
              <button className="btn" type="submit" disabled={busy || !selectedCaseId}>
                <Upload size={14} /> {busy ? "Uploading & Parsing..." : "Upload Document"}
              </button>
            </form>
          ) : (
            <form onSubmit={onSubmitText} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="field">
                Document Title
                <input
                  required
                  placeholder="e.g., Lab Audit Memo 2026-03"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                />
              </label>
              <label className="field">
                Synthetic Text Content
                <textarea
                  required
                  rows={5}
                  placeholder="Paste incident report or inventory log..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
              </label>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Saving..." : "Save Text Document"}
              </button>
            </form>
          )}
        </div>

        {/* Downloadable Sample Datasets Card */}
        <div className="card">
          <h2>Downloadable Classroom Sample Files</h2>
          <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
            Use these pre-built synthetic files during your project demonstration to test TXT, CSV, JSON, PDF, and DOCX ingestion.
          </p>
          {samples.length === 0 ? (
            <p className="muted">No sample files found.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {samples.map((s) => (
                <div key={s.filename} className="evidence-item" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{s.filename}</div>
                    <div className="mono muted" style={{ fontSize: 11 }}>
                      {s.file_type.toUpperCase()} • {(s.size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <a
                    className="btn ghost sm"
                    href={`/api/documents/samples/${encodeURIComponent(s.filename)}`}
                    download={s.filename}
                  >
                    <Download size={13} /> Download
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Uploaded Documents Table */}
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="row" style={{ justifyContent: "space-between", padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
          <h2 style={{ margin: 0 }}>Ingested Documents ({docs.length})</h2>
          <select aria-label="Filter documents by case" value={filterCaseId} onChange={(e) => setFilterCaseId(e.target.value)}>
            <option value="">All Cases</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>{c.case_code}</option>
            ))}
          </select>
        </div>

        {docs.length === 0 ? (
          <div className="empty" style={{ border: "none" }}>No documents uploaded for this selection yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Type</th>
                  <th>Case</th>
                  <th>Upload Status</th>
                  <th>Processing Status</th>
                  <th>Extracted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button
                        type="button"
                        onClick={() => setActivePreview(d)}
                        style={{ background: "none", border: "none", padding: 0, fontWeight: 600, color: "var(--blue-600)", textAlign: "left" }}
                      >
                        {d.filename}
                      </button>
                      {d.error_message && <div className="error" style={{ fontSize: 11 }}>{d.error_message}</div>}
                    </td>
                    <td><span className="chip">{d.file_type}</span></td>
                    <td className="mono">{d.case_code}</td>
                    <td><span className="chip ok">{d.upload_status}</span></td>
                    <td>
                      <span className={`chip ${d.processing_status === "processed" ? "ok" : d.processing_status === "error" ? "danger" : "gold"}`}>
                        {d.processing_status}
                      </span>
                      {d.processing_time_ms > 0 && <span className="mono muted" style={{ marginLeft: 6, fontSize: 11 }}>{d.processing_time_ms}ms</span>}
                    </td>
                    <td className="mono">{d.extracted_count} entities</td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          className="btn sm"
                          disabled={processingId === d.id}
                          onClick={() => onProcess(d.id)}
                        >
                          <Cpu size={13} /> {processingId === d.id ? "Running..." : d.processing_status === "processed" ? "Re-run NLP" : "Process"}
                        </button>
                        {getSessionUser()?.role === "admin" && (
                          <button className="btn ghost sm" onClick={() => onDelete(d)} style={{ color: "var(--danger)" }} aria-label={`Delete ${d.filename}`}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activePreview && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Extracted Text Preview — {activePreview.filename}</h2>
            <button className="btn ghost sm" onClick={() => setActivePreview(null)}>Close Preview</button>
          </div>
          <pre className="mono" style={{ whiteSpace: "pre-wrap", background: "var(--surface-2)", padding: 14, borderRadius: 8, margin: 0, fontSize: 12, lineHeight: 1.5 }}>
            {activePreview.text_preview || "No preview available."}
          </pre>
        </div>
      )}
    </div>
  );
}
