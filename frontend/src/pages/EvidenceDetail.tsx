import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

type Detail = {
  id: string;
  title: string;
  body: string;
  source_ref: string;
  recorded_at: string;
  integrity_hash: string;
  is_integrity_drill: boolean;
  entity_ids: string[];
  dataset_label: string;
};

type Verify = {
  verified: boolean;
  status_label: string;
  stored_hash: string;
  computed_hash: string;
  is_integrity_drill: boolean;
};

export default function EvidenceDetail() {
  const { id } = useParams();
  const [data, setData] = useState<Detail | null>(null);
  const [verify, setVerify] = useState<Verify | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Detail>(`/api/evidence/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  async function runVerify() {
    setBusy(true);
    setVerify(null);
    try {
      setVerify(await api<Verify>(`/api/evidence/${id}/verify`, { method: "POST" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verify failed");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="empty error">{error}</div>;
  if (!data) return <div className="empty">Loading evidence record…</div>;

  return (
    <div>
      <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
        <Link to="/evidence">← Evidence</Link>
      </p>

      <div className="page-header">
        <div>
          <h1>{data.title}</h1>
          <div className="row" style={{ marginTop: 6 }}>
            <span className="chip">{data.dataset_label}</span>
            <span className="mono muted">{data.source_ref}</span>
            <span className="mono muted">{data.recorded_at}</span>
          </div>
        </div>
        {data.is_integrity_drill && (
          <div
            className="chip gold"
            style={{ whiteSpace: "nowrap", alignSelf: "flex-start", padding: "6px 12px" }}
          >
            ⚠ Integrity drill record
          </div>
        )}
      </div>

      {data.is_integrity_drill && (
        <div
          className="card"
          style={{
            borderColor: "rgba(196,163,90,0.4)",
            background: "rgba(196,163,90,0.06)",
            marginBottom: 14,
            fontSize: 13,
          }}
        >
          This record was seeded with an intentional SHA-256 mismatch for demonstration purposes.
          Click <strong>Verify evidence</strong> to observe the integrity failure detection.
        </div>
      )}

      {/* Source body */}
      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Source record</h2>
        <p style={{ fontSize: 14, lineHeight: 1.7, margin: "0 0 16px" }}>{data.body}</p>

        {/* Stored hash */}
        <h2 style={{ marginTop: 16 }}>Stored SHA-256</h2>
        <div className="hash-block">{data.integrity_hash}</div>

        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn" onClick={runVerify} disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                Verifying…
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M2 8l4 4 8-8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Verify evidence
              </>
            )}
          </button>
        </div>

        {verify && (
          <div className="copilot-result" style={{ marginTop: 16 }}>
            {verify.verified ? (
              <div className="integrity-ok">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M4.5 8l2.5 2.5 4.5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Integrity verified — {verify.status_label}
              </div>
            ) : (
              <div className="integrity-bad">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                Integrity mismatch — {verify.status_label}
              </div>
            )}

            <div style={{ marginTop: 12 }}>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                Computed hash
              </div>
              <div className={`hash-block ${verify.verified ? "" : "hash-bad"}`}>
                {verify.computed_hash}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 8, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                Stored hash
              </div>
              <div className="hash-block">{verify.stored_hash}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
