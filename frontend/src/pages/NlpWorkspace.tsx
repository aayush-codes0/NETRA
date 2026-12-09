import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cpu, Send } from "lucide-react";
import { api } from "../api";

type CaseRow = { id: number; case_code: string; title: string };
type NlpResult = {
  extraction_method: string;
  confidence_note: string;
  processing_time_ms: number;
  preprocessing: {
    char_count: number;
    word_count: number;
    sentence_count: number;
    cleaned_preview: string;
  };
  entities: {
    text: string;
    normalized_text: string;
    category: string;
    source_snippet: string;
    extraction_method: string;
    is_duplicate: boolean;
    occurrence_count: number;
  }[];
  relationships: { source: string; target: string; rel_type: string; evidence_sentence: string }[];
  category_counts: Record<string, number>;
  pipeline_stages: string[];
  queued_count?: number;
};

const PRESETS: { label: string; text: string }[] = [
  {
    label: "Missing Lab Equipment",
    text: "On 2026-02-14, Dr. Meenakshi Verma reported a missing Digital Oscilloscope EQP-4012 and Thermal Camera EQP-4019 from Block C Robotics Lab. Lab Technician Suresh Nair confirmed the units were supplied by Apex Scientific Instruments Pvt Ltd through Campus Central Stores at Warehouse Bay 4.",
  },
  {
    label: "Duplicate Supplier Audit",
    text: "Audit record REC-881 dated 18 Mar 2026 notes that Ananya Deshmukh and Priya Menon flagged duplicate vendor entries for Vertex Microelectronics Pvt Ltd and Vertex Micro-Electronics Ltd on Invoice INV-9910. Delivery Manifest DEL-2044 from Eastern Campus Logistics arrived at Warehouse Bay 2.",
  },
  {
    label: "Calibration Transfer Log",
    text: "Prof. Rajesh Kulkarni transferred Spectrum Analyzer ASSET-109 to Horizon Calibration Labs in Pune on 2026-03-05. No return receipt has been logged by Campus Central Stores.",
  },
];

export default function NlpWorkspace() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [caseId, setCaseId] = useState("");
  const [text, setText] = useState(PRESETS[0].text);
  const [result, setResult] = useState<NlpResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api<CaseRow[]>("/api/cases")
      .then((c) => {
        setCases(c);
        if (c.length > 0) setCaseId(String(c[0].id));
      })
      .catch(() => {});
  }, []);

  async function runAnalysis(saveToReview = false) {
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api<NlpResult>("/api/nlp/analyze", {
        method: "POST",
        body: JSON.stringify({
          text,
          case_id: caseId ? Number(caseId) : null,
          save_to_review: saveToReview,
        }),
      });
      setResult(res);
      if (saveToReview && res.queued_count !== undefined) {
        setNotice(`Queued ${res.queued_count} extracted entities for human review.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "NLP analysis failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">NLP Pipeline Demonstration</span>
          <h1>Named Entity Recognition &amp; Preprocessing</h1>
          <p className="lede">
            Demonstrate transparent rule-based NER, text preprocessing, entity categorization, duplicate consolidation, and co-occurrence linking on synthetic text.
          </p>
        </div>
        <Link className="btn ghost sm" to="/review">Open Extraction Review →</Link>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Synthetic Input Text</h2>
            <div className="row" style={{ gap: 6 }}>
              {PRESETS.map((p) => (
                <button key={p.label} type="button" className="btn ghost sm" onClick={() => setText(p.text)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter synthetic document text..."
            style={{ width: "100%", marginBottom: 12 }}
          />

          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn" onClick={() => runAnalysis(false)} disabled={busy}>
                <Cpu size={14} /> {busy ? "Analyzing..." : "Run NLP Pipeline"}
              </button>
              <select aria-label="Target case for review queue" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>{c.case_code}</option>
                ))}
              </select>
              <button className="btn ghost" onClick={() => runAnalysis(true)} disabled={busy || !caseId}>
                <Send size={14} /> Queue to Review
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <h2>Transparent Pipeline Architecture</h2>
          <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
            NETRA uses a deterministic, rule-based &amp; pattern-driven NLP engine. It does <strong>not</strong> fabricate probabilistic confidence scores.
          </p>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: "var(--navy-700)" }}>
            <li><strong>Text Normalization:</strong> Standardizes whitespace, quotes, dashes, and line breaks.</li>
            <li><strong>Sentence Segmentation:</strong> Abbreviation-aware splitting (preserves <code>Dr.</code>, <code>Prof.</code>, <code>Pvt. Ltd.</code>).</li>
            <li><strong>Pattern &amp; Lexicon NER:</strong> Extracts Persons, Organizations, Locations, Dates, Equipment, and Identifiers.</li>
            <li><strong>Duplicate Consolidation:</strong> Normalizes corporate suffixes &amp; uses sequence similarity (threshold 0.88) to merge duplicates.</li>
            <li><strong>Co-occurrence Linking:</strong> Infers candidate relationship edges from sentence context.</li>
          </ol>
        </div>
      </div>

      {result && (
        <>
          <div className="grid stats" style={{ marginBottom: 18 }}>
            <div className="card stat">
              <div className="k">Extraction Method</div>
              <div className="v" style={{ fontSize: 18 }}>{result.extraction_method}</div>
            </div>
            <div className="card stat">
              <div className="k">Processing Time</div>
              <div className="v accent">{result.processing_time_ms} ms</div>
            </div>
            <div className="card stat">
              <div className="k">Words / Sentences</div>
              <div className="v">{result.preprocessing.word_count} / {result.preprocessing.sentence_count}</div>
            </div>
            <div className="card stat">
              <div className="k">Unique Entities</div>
              <div className="v ok">{result.entities.length}</div>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden", marginBottom: 18 }}>
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
              <h2 style={{ margin: 0 }}>Extracted Entities ({result.entities.length})</h2>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Surface Text</th>
                    <th>Normalized Entity</th>
                    <th>Category</th>
                    <th>Method</th>
                    <th>Occurrences</th>
                    <th>Source Context</th>
                  </tr>
                </thead>
                <tbody>
                  {result.entities.map((ent, idx) => (
                    <tr key={`${ent.normalized_text}-${idx}`}>
                      <td><strong>{ent.text}</strong></td>
                      <td>
                        {ent.normalized_text}
                        {ent.is_duplicate && <span className="chip gold" style={{ marginLeft: 6 }}>Merged Variant</span>}
                      </td>
                      <td><span className="chip accent">{ent.category}</span></td>
                      <td className="mono">{ent.extraction_method}</td>
                      <td className="mono">{ent.occurrence_count}x</td>
                      <td className="muted" style={{ fontSize: 12, maxWidth: 360 }}>{ent.source_snippet}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {result.relationships.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
                <h2 style={{ margin: 0 }}>Candidate Co-occurrence Relationships ({result.relationships.length})</h2>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Source Entity</th>
                      <th>Relationship</th>
                      <th>Target Entity</th>
                      <th>Evidence Sentence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.relationships.map((r, i) => (
                      <tr key={i}>
                        <td><strong>{r.source}</strong></td>
                        <td><span className="chip">{r.rel_type}</span></td>
                        <td><strong>{r.target}</strong></td>
                        <td className="muted" style={{ fontSize: 12 }}>{r.evidence_sentence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
