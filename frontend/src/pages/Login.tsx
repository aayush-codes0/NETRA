import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, setSession } from "../api";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await api<{ access_token: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setSession(data.access_token);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login">
      {/* Hero panel */}
      <div className="login-hero">
        <div className="login-hero-badge">
          <svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="currentColor"/></svg>
          SIH 2026 — Ministry of Home Affairs
        </div>
        <h1>
          <span>N</span>ETRA
        </h1>
        <p className="login-hero-tagline">
          Network &amp; Entity Tracking for Risk Analysis
        </p>
        <div className="login-hero-features">
          {[
            "Relationship graph built from investigation records",
            "NetworkX analytics: betweenness, PageRank, community detection",
            "SHA-256 evidence integrity verification",
            "AI investigation copilot backed by graph paths & evidence",
            "Role-based access & audit logging",
          ].map((f) => (
            <div className="login-feature" key={f}>
              <div className="login-feature-dot" />
              {f}
            </div>
          ))}
        </div>
      </div>

      {/* Form panel */}
      <div className="login-form-panel">
        <div className="login-form-inner">
          <div className="brand" style={{ marginBottom: 32 }}>
            <div className="brand-icon">N</div>
            NETRA
            <span className="sub">Investigator workspace</span>
          </div>

          <form onSubmit={onSubmit}>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              autoComplete="username"
              autoFocus
            />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
            />
            {error && <p className="error" style={{ marginTop: 10, fontSize: 13 }}>{error}</p>}
            <button className="btn login-submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  Authenticating…
                </>
              ) : (
                "Sign in to workspace"
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
