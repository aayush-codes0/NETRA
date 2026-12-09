import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

type Row = {
  id: string;
  title: string;
  source_ref: string;
  recorded_at: string;
  is_integrity_drill: boolean;
};

export default function Evidence() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filterDrill, setFilterDrill] = useState(false);

  useEffect(() => {
    api<Row[]>("/api/evidence")
      .then(setRows)
      .catch((err) => setError(err.message));
  }, []);

  const filtered = rows?.filter((row) => {
    const matchesSearch =
      row.title.toLowerCase().includes(search.toLowerCase()) ||
      row.source_ref.toLowerCase().includes(search.toLowerCase());
    const matchesDrill = filterDrill ? row.is_integrity_drill : true;
    return matchesSearch && matchesDrill;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Evidence Records</h1>
          <p className="lede">
            Canonical investigation source records backed by SHA-256 cryptographic integrity hashes.
          </p>
        </div>
        {rows && (
          <span className="chip" style={{ alignSelf: "flex-start" }}>
            {rows.length} total records
          </span>
        )}
      </div>

      <div className="row" style={{ marginBottom: 16 }}>
        <input
          placeholder="Search by title or source ref…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 260 }}
        />
        <label className="muted" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={filterDrill}
            onChange={(e) => setFilterDrill(e.target.checked)}
          />
          Show integrity drills only
        </label>
        {search && (
          <button className="btn ghost sm" onClick={() => setSearch("")}>
            Clear
          </button>
        )}
      </div>

      {error && <div className="empty error">{error}</div>}
      {!rows && <div className="empty">Loading evidence records…</div>}
      {rows && filtered && !filtered.length && (
        <div className="empty">No evidence records match your search criteria.</div>
      )}

      {filtered && filtered.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Title &amp; Flag</th>
                <th>Source Reference</th>
                <th>Recorded Date</th>
                <th style={{ width: 90 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Link to={`/evidence/${row.id}`} style={{ fontWeight: 500 }}>
                        {row.title}
                      </Link>
                      {row.is_integrity_drill && (
                        <span className="chip gold" style={{ fontSize: 10 }}>
                          ⚠ Integrity Drill
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="mono muted" style={{ fontSize: 12 }}>
                    {row.source_ref}
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>
                    {row.recorded_at.slice(0, 10)}
                  </td>
                  <td>
                    <Link className="btn ghost sm" to={`/evidence/${row.id}`}>
                      Verify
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
