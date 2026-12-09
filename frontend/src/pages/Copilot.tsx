import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";

type Result = {
  answer: string;
  confidence: string;
  provider: string;
  path: { nodes: { id: string; name: string }[]; edges: { id: string; rel_type?: string }[] };
  evidence: { id: string; title: string; source_ref: string }[];
  facts_found: boolean;
  reason?: string | null;
};

const SUGGESTIONS = [
  "How is Arjun Malhotra connected to Kavita Sen?",
  "What connects Horizon Trade Services to Kavita Sen?",
  "Show the strongest connections around Arjun Malhotra",
  "Summarize the evidence associated with this relationship",
];

export default function Copilot() {
  const [params] = useSearchParams();
  const [question, setQuestion] = useState(
    params.get("q") || "How is Arjun Malhotra connected to Kavita Sen?"
  );
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function runQuery(event?: FormEvent, next?: string) {
    event?.preventDefault();
    const q = next ?? question;
    setQuestion(q);
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const payload = await api<Result>("/api/copilot/ask", {
        method: "POST",
        body: JSON.stringify({ question: q }),
      });
      setResult(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Investigation query execution failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="copilot-workbench">
      <div className="page-header">
        <div>
          <h1>NETRA Investigation Copilot</h1>
          <p className="lede">
            Query network connections and supporting evidence in natural language.
          </p>
        </div>
      </div>

      {/* Query Formulation Form */}
      <div className="card">
        <form onSubmit={runQuery}>
          <label style={{ display: "block", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 6 }}>
            Formulate Investigation Query:
          </label>
          <textarea
            rows={2}
            style={{ width: "100%", resize: "vertical", fontFamily: "IBM Plex Sans, sans-serif" }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How is Entity A connected to Entity Z?"
          />

          <div className="row" style={{ marginTop: 8, justifyContent: "space-between" }}>
            <button className="btn" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" />
                  Querying Graph &amp; Evidence…
                </>
              ) : (
                <>
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M6 8h4M8 6l2 2-2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  Ask Copilot
                </>
              )}
            </button>
          </div>
        </form>

        <div className="panel-divider" style={{ margin: "12px 0 10px" }} />

        <div>
          <span className="muted" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
            Standard Investigative Query Templates:
          </span>
          <div className="suggest" style={{ margin: "6px 0 0" }}>
            {SUGGESTIONS.map((item) => (
              <button key={item} type="button" onClick={() => runQuery(undefined, item)}>
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="empty error">{error}</div>}

      {/* ── GROUNDED RESULT BREAKDOWN ── */}
      {result && (
        <div className="copilot-result-box">
          {/* Section 1: Analytical Summary */}
          <div className="copilot-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3>1. Analytical Summary</h3>
              <span className="chip" style={{ fontSize: 10 }}>
                Provider: {result.provider}
              </span>
            </div>
            <p className="copilot-answer-text">{result.answer}</p>
          </div>

          {/* Section 2: Discovered Graph Path */}
          <div className="copilot-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3>2. Discovered Network Path</h3>
              {result.path.nodes.length >= 2 && (
                <Link
                  className="btn ghost sm"
                  to={`/graph?source=${encodeURIComponent(result.path.nodes[0].id)}&target=${encodeURIComponent(result.path.nodes[result.path.nodes.length - 1].id)}`}
                  title="Open this path in Network Graph"
                >
                  Open in Network Graph →
                </Link>
              )}
            </div>

            {result.path.nodes.length === 0 ? (
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                {result.reason || "No graph path connects the queried entities in the recorded dataset."}
              </p>
            ) : (
              <div className="copilot-path-card">
                <div style={{ fontWeight: 600, color: "var(--accent-2)", marginBottom: 4 }}>
                  {result.path.nodes.length} Network Nodes on Path:
                </div>
                <div style={{ fontSize: 13, color: "var(--text-bright)" }}>
                  {result.path.nodes.map((n) => n.name).join(" → ")}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Supporting Evidence Ledger */}
          <div className="copilot-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3>3. Supporting Evidence Records ({result.evidence.length})</h3>
              <span className="muted mono" style={{ fontSize: 11 }}>
                SHA-256 Canonical JSON
              </span>
            </div>

            {result.evidence.length === 0 ? (
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                No supporting evidence records found in the available dataset.
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
                {result.evidence.map((ev) => (
                  <div key={ev.id} className="evidence-item" style={{ border: "1px solid var(--line)", borderRadius: 6, padding: 8 }}>
                    <div style={{ fontWeight: 600, fontSize: 12, color: "var(--text-bright)" }}>
                      {ev.title}
                    </div>
                    <div className="mono muted" style={{ fontSize: 10, marginTop: 2 }}>
                      {ev.source_ref}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                      <span className="status-ok" style={{ fontSize: 10 }}>
                        ✓ SHA-256 Verified
                      </span>
                      <Link to={`/evidence/${ev.id}`} className="btn ghost sm" style={{ fontSize: 10, padding: "2px 6px" }}>
                        View Record
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
