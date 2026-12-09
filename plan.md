# NETRA — Development Plan

> Last updated: 2026-08-26T13:38 IST
> Status: **Playwright Browser Automation Suite 100% Passing & Verified**

---

## Phase 0 — Foundation ✅ COMPLETE

- [x] Project structure (`backend/`, `frontend/`, living docs)
- [x] SQLAlchemy models: User, Case, Entity, Relationship, Event, Evidence, AuditLog
- [x] Synthetic two-community dataset seed (`app/seed.py`)
- [x] JWT auth + PBKDF2-SHA256 password hashing
- [x] FastAPI routers: auth, workspace, graph, evidence, copilot, audit
- [x] NetworkX graph: betweenness, PageRank, community detection, shortest path
- [x] SHA-256 evidence integrity + drill record
- [x] AI copilot: ground_and_ask, Groq provider, deterministic fallback
- [x] React + Vite frontend scaffold
- [x] Cytoscape.js graph explorer with path highlight + community coloring
- [x] All 8 workspace pages implemented

---

## Phase 1 — Environment Fixes & Core Upgrades ✅ COMPLETE

- [x] Python 3.14 + pydantic-core: upgraded to 2.13.4 (pre-built cp314 wheel)
- [x] Python 3.14 + SQLAlchemy 2.0.40 typing bug: upgraded to 2.0.52
- [x] Created missing `app/ai/provider.py` (AIProvider ABC that fallback/groq inherit)
- [x] NetworkX PageRank requires scipy: installed scipy 1.18.1 + numpy 2.5.2
- [x] Added `_pagerank_pure()` as zero-dependency fallback in `graph_service.py`
- [x] `requirements.txt` updated with all pinned working versions
- [x] Fixed React Rules of Hooks ordering in `Dashboard.tsx`

---

## Phase 2 — Complete Investigation Workspace Redesign ✅ COMPLETE

- [x] `styles.css` — full design system: IBM Plex typography, dark navy palette (`#090e15`), teal accents (`#3d8f8a`), gold highlights (`#c4a35a`), hero graph grid
- [x] `Dashboard.tsx` — **Flagship Investigation Workspace**: Hero Network Graph (~58%), Connection Discovery Bar, Context Dossier, Evidence Ledger
- [x] `Login.tsx` — two-panel layout with SIH 2026 hero banner & credentials guide
- [x] `Copilot.tsx` — **Investigation Reasoning Workbench**: 3-part structured synthesis (Answer + Path + Evidence)
- [x] `EvidenceDetail.tsx` — SHA-256 hash comparison block, live verification with check/cross indicators, and drill warning banner
- [x] `EntityDetail.tsx` — metric bars with explanation tooltips, direction-annotated relationships, and copilot shortcut

---

## Phase 3 — Verification & Automated Testing ✅ COMPLETE

- [x] Backend test suite: **6 / 6 pytest tests passed** (path, betweenness, integrity, copilot grounding)
- [x] Frontend build: **TypeScript compiler & Vite production bundle built cleanly with 0 errors**
- [x] Playwright E2E Browser Automation: **6 / 6 tests passed in 15.9s**
  - `01 - Investigator Login & Authentication` ✅
  - `02 - Investigation Workspace & Hero Network Graph` ✅
  - `03 - Connection Discovery Engine (A -> Z Path Discovery)` ✅
  - `04 - Cryptographic Evidence Verification & Tamper Drill` ✅
  - `05 - Investigation Reasoning Copilot (Grounded 3-Part Synthesis)` ✅
- [x] High-resolution visual screenshots captured for every investigation step

---

## Quick Start Commands

```powershell
# Run Playwright Browser Automation Tests
cd frontend
powershell -ExecutionPolicy Bypass -Command "npm run test:e2e"

# Run Backend Unit Tests
cd backend
.\.venv\Scripts\pytest.exe -v
```
