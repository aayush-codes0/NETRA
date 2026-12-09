import { useEffect, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { api, downloadWithAuth } from "../api";

type CaseRow = { id: number; case_code: string; title: string };
type ReportData = {
  generated_at: string;
  dataset_label: string;
  case_summary: {
    id: number;
    case_code: string;
    title: string;
    status: string;
    entities: number;
    documents: number;
    relationships: number;
  }[];
  document_summary: {
    total: number;
    processed: number;
    pending: number;
    error: number;
    avg_processing_time_ms: number;
  };
  extraction_summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    corrected: number;
  };
  category_distribution: { category: string; count: number }[];
  graph_summary: { nodes: number; edges: number };
  nlp_evaluation: {
    dataset_name: string;
    extraction_method: string;
    total_documents: number;
    total_expected: number;
    total_predicted: number;
    true_positives: number;
    false_positives: number;
    false_negatives: number;
    precision: number;
    recall: number;
    f1_score: number;
    avg_processing_time_ms: number;
    per_category: Record<string, { tp: number; fp: number; fn: number; precision: number; recall: number; f1_score: number }>;
    samples: {
      id: string;
      title: string;
      expected_count: number;
      predicted_count: number;
      true_positives: number;
      precision: number;
      recall: number;
      f1_score: number;
      processing_time_ms: number;
    }[];
  };
};

export default function Reports() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [caseId, setCaseId] = useState<string>("");
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState("");

  useEffect(() => {
    api<CaseRow[]>("/api/cases").then(setCases).catch(() => {});
  }, []);

  useEffect(() => {
    const q = caseId ? `?case_id=${caseId}` : "";
    api<ReportData>(`/api/reports/summary${q}`)
      .then(setReport)
      .catch((err) => setError(err.message));
  }, [caseId]);

  async function handleExport(type: "csv" | "pdf") {
    setExporting(type);
    setError("");
    try {
      const q = caseId ? `?case_id=${caseId}` : "";
      await downloadWithAuth(`/api/reports/export/${type}${q}`, `netra_evaluation_report.${type}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting("");
    }
  }

  if (error && !report) return <div className="alert error">{error}</div>;
  if (!report) return <div className="empty">Generating academic evaluation report...</div>;

  const ev = report.nlp_evaluation;

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Academic Evaluation</span>
          <h1>Reports &amp; Result Analysis</h1>
          <p className="lede">
            Real-time database summary, graph metrics, and live Precision / Recall / F1 evaluation on the synthetic benchmark dataset.
          </p>
        </div>
        <div className="row">
          <select aria-label="Filter report by case" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
            <option value="">All Cases</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>{c.case_code}</option>
            ))}
          </select>
          <button className="btn ghost sm" onClick={() => handleExport("csv")} disabled={exporting === "csv"}>
            <FileSpreadsheet size={14} /> {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </button>
          <button className="btn sm" onClick={() => handleExport("pdf")} disabled={exporting === "pdf"}>
            <Download size={14} /> {exporting === "pdf" ? "Generating..." : "Export PDF Report"}
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {/* Summary KPIs */}
      <div className="grid stats" style={{ marginBottom: 18 }}>
        <div className="card stat">
          <div className="k">Graph Nodes</div>
          <div className="v accent">{report.graph_summary.nodes}</div>
        </div>
        <div className="card stat">
          <div className="k">Graph Edges</div>
          <div className="v">{report.graph_summary.edges}</div>
        </div>
        <div className="card stat">
          <div className="k">Processed Docs</div>
          <div className="v">{report.document_summary.processed} / {report.document_summary.total}</div>
        </div>
        <div className="card stat">
          <div className="k">Avg Doc Time</div>
          <div className="v">{report.document_summary.avg_processing_time_ms} ms</div>
        </div>
        <div className="card stat">
          <div className="k">Approved / Corrected</div>
          <div className="v ok">{report.extraction_summary.approved + report.extraction_summary.corrected}</div>
        </div>
      </div>

      {/* Live NLP Evaluation Metrics */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0 }}>NLP Pipeline Evaluation ({ev.dataset_name})</h2>
            <p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
              Calculated live against manually annotated ground-truth entities using <code>{ev.extraction_method}</code>.
            </p>
          </div>
          <span className="chip accent">Avg Benchmark Time: {ev.avg_processing_time_ms} ms</span>
        </div>

        <div className="grid stats" style={{ marginBottom: 16 }}>
          <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>
            <div className="muted" style={{ fontSize: 11 }}>PRECISION</div>
            <strong style={{ fontSize: 24, color: "var(--blue-600)" }}>{(ev.precision * 100).toFixed(1)}%</strong>
          </div>
          <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>
            <div className="muted" style={{ fontSize: 11 }}>RECALL</div>
            <strong style={{ fontSize: 24, color: "var(--blue-600)" }}>{(ev.recall * 100).toFixed(1)}%</strong>
          </div>
          <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>
            <div className="muted" style={{ fontSize: 11 }}>F1-SCORE</div>
            <strong style={{ fontSize: 24, color: "var(--ok)" }}>{(ev.f1_score * 100).toFixed(1)}%</strong>
          </div>
          <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>
            <div className="muted" style={{ fontSize: 11 }}>TP / FP / FN</div>
            <strong className="mono" style={{ fontSize: 18 }}>{ev.true_positives} / {ev.false_positives} / {ev.false_negatives}</strong>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Entity Category</th>
                <th>True Positives</th>
                <th>False Positives</th>
                <th>False Negatives</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1-Score</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(ev.per_category).map(([cat, m]) => (
                <tr key={cat}>
                  <td><span className="chip accent">{cat}</span></td>
                  <td className="mono">{m.tp}</td>
                  <td className="mono">{m.fp}</td>
                  <td className="mono">{m.fn}</td>
                  <td className="mono">{(m.precision * 100).toFixed(1)}%</td>
                  <td className="mono">{(m.recall * 100).toFixed(1)}%</td>
                  <td className="mono"><strong>{(m.f1_score * 100).toFixed(1)}%</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Summary Table */}
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
          <h2 style={{ margin: 0 }}>Case-Level Breakdown</h2>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Case Code</th>
                <th>Title</th>
                <th>Status</th>
                <th>Entities</th>
                <th>Documents</th>
                <th>Relationships</th>
              </tr>
            </thead>
            <tbody>
              {report.case_summary.map((c) => (
                <tr key={c.id}>
                  <td className="mono">{c.case_code}</td>
                  <td><strong>{c.title}</strong></td>
                  <td><span className="chip">{c.status}</span></td>
                  <td className="mono">{c.entities}</td>
                  <td className="mono">{c.documents}</td>
                  <td className="mono">{c.relationships}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
