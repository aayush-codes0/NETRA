# CLAUDE.md — NETRA Agent & Workspace Instructions

## Purpose

NETRA is an investigator-focused criminal network intelligence system for SIH 2026 (SIH26189).
The product USP is: **answer + graph path + supporting evidence**.
Dataset is synthetic.

## Core Rules

- **The Network Graph is the visual centerpiece**: Keep the interactive graph dominant (~55–60% of viewport).
- **Never regress to generic SaaS/admin dashboard patterns**: No giant KPI cards, no decorative charts, no neon cyberpunk gradients.
- **Investigator-first hierarchy**: `INVESTIGATION → NETWORK → CONNECTION → EVIDENCE`.
- **Honest language only**: `relationship detected`, `associated entity`, `evidence record`, `analytical indicator`.
- **No invented evidence**: Copilot must always ground answers in graph facts before calling LLM.
- **UI hierarchy**: Keep graph-first investigation surfaces, compact intelligence rails, and evidence actions attached to findings; avoid generic KPI/card dashboards.
- **Visual direction**: Use the neo-brutalist system in `frontend/src/styles.css`: warm paper, thick ink rules, hard shadows, editorial type, and restrained blue/lime/yellow semantics.

## Architecture

- `backend/app`: FastAPI, SQLite via SQLAlchemy 2.0.52, NetworkX 3.4.2 graph engine with pure-Python PageRank fallback.
- `frontend`: React 18, TypeScript, Vite, Cytoscape.js canvas.
- Auth: JWT HS256, PBKDF2-SHA256 passwords.
- Integrity: SHA-256 canonical JSON.
- AI: Grounded graph retrieval in `app/ai/copilot.py` → Groq or deterministic fallback.

## Testing

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

## QA status (2026-08-26)

- Live verification passed 7/7 backend tests and 6/6 Playwright tests.
- Graph Explorer path evidence binding is covered by a regression test.
- Frontend navigation uses a responsive drawer below 860px; Graph Explorer uses the same canvas-first visual hierarchy as the Dashboard.
- Current status: PASS WITH MINOR ISSUES. See [QA_REPORT.md](QA_REPORT.md).
