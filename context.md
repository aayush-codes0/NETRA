# NETRA — Project Context

> Last updated: 2026-08-26T13:28 IST
> Status: **Investigator-First Criminal Network Workspace Redesign Complete**

---

## What is NETRA?

**N**etwork **E**ntity **T**racking for **R**isk **A**nalysis.

SIH 2026 problem statement **SIH26189** — *AI-Powered Criminal Network Analysis System*, Ministry of Home Affairs.

NETRA turns fragmented investigation records into an explainable relationship graph for investigators. It is an **investigator workspace**, not a generic admin dashboard or chatbot. The product USP is:

> **Answer + graph path + supporting evidence**

All data is **SYNTHETIC INVESTIGATION DATA**. NETRA is a decision-support tool. It does not label people as criminals from scores.

---

## Workspace Architecture: INVESTIGATION → NETWORK → CONNECTION → EVIDENCE

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ NETRA INVESTIGATION WORKSPACE                                                          │
├───────────────┬──────────────────────────────────────────┬─────────────────────────────┤
│ COMPACT RAIL  │  HERO NETWORK GRAPH (~58% Viewport)      │  INVESTIGATION CONTEXT /    │
│               │                                          │  ENTITY INTELLIGENCE        │
│ [Dashboard]   │  • Interactive 2D NetworkX graph canvas  │                             │
│ [Graph Lab]   │  • Community detection color schemes     │  • Active Case Dossier      │
│ [Cases]       │  • 1-hop selection + node dimming        │  • Bridge Entity Analytics  │
│ [Entities]    │  • Gold shortest-path animation          │  • Entity Dossier & Metrics │
│ [Evidence]    │  • Top connection discovery toolbar      │  • Discovered Path Hops     │
│ [Copilot]     │                                          │                             │
│ [Audit]       │                                          │                             │
├───────────────┴──────────────────────────────────────────┴─────────────────────────────┤
│ SUPPORTING EVIDENCE LEDGER & TIMELINE (Cryptographic SHA-256 Verified Records)         │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Backend File Map — `backend/app/`

| File | Purpose |
|---|---|
| `main.py` | FastAPI application, CORS middleware, startup database seeder |
| `models.py` | SQLAlchemy ORM models: User, Case, Entity, Relationship, Event, Evidence, AuditLog |
| `seed.py` | Seeds synthetic two-community criminal network dataset on initial startup |
| `graph_service.py` | NetworkX graph builder; degree, betweenness, pure-Python PageRank, modularity, shortest path |
| `integrity.py` | SHA-256 canonical JSON hashing and cryptographic verification |
| `auth.py` | PBKDF2-SHA256 password hashing, JWT HS256 token generation and validation |
| `audit.py` | AuditLog recorder for investigator workspace actions |
| `config.py` | Pydantic-settings configuration reader |
| `ai/provider.py` | AIProvider abstract base class |
| `ai/copilot.py` | `ground_and_ask()`: retrieves graph facts and evidence first, then queries AI provider |
| `ai/factory.py` | Selects GroqProvider or FallbackProvider based on GROQ_API_KEY presence |
| `ai/groq.py` | Groq API integration using `llama-3.1-8b-instant` |
| `ai/fallback.py` | Deterministic template-based answer generator from retrieved facts |
| `routers/auth.py` | `POST /api/auth/login` |
| `routers/workspace.py` | `GET /api/dashboard`, `/api/cases`, `/api/cases/:id`, `/api/entities`, `/api/entities/:id` |
| `routers/graph.py` | `GET /api/graph`, `/api/graph/path`, `/api/graph/expand/:id` |
| `routers/evidence.py` | `GET /api/evidence`, `GET /api/evidence/:id`, `POST /api/evidence/:id/verify` |
| `routers/copilot.py` | `POST /api/copilot/ask` |
| `routers/ops.py` | `GET /api/audit`, `GET /api/settings` |

---

## Frontend File Map — `frontend/src/`

| File | Purpose |
|---|---|
| `App.tsx` | Shell navigation with inline SVG icons, workspace/intelligence sections, animated live topbar dot |
| `api.ts` | Fetch client wrapper with JWT bearer auth injection and auto-redirect on 401 |
| `styles.css` | Complete design system: dark navy palette (`#090e15`), teal accents (`#3d8f8a`), gold highlights (`#c4a35a`), hero graph grid |
| `pages/Dashboard.tsx` | **Flagship Investigation Workspace**: Hero Network Graph (~58%), Connection Discovery Bar, Context Dossier, Evidence Ledger |
| `pages/Login.tsx` | Two-panel layout with SIH 2026 hero banner & credentials guide |
| `pages/GraphExplorer.tsx` | Advanced full-screen network graph analytics workbench |
| `pages/Entities.tsx` & `pages/EntityDetail.tsx` | Entity directories & dossiers with centrality metric bars and directional links |
| `pages/Cases.tsx` & `pages/CaseDetail.tsx` | Case files with chronological event timelines and linked entities |
| `pages/Evidence.tsx` & `pages/EvidenceDetail.tsx` | Cryptographic evidence ledger with live SHA-256 verification and drill detection |
| `pages/Copilot.tsx` | **Investigation Reasoning Workbench**: 3-part structured synthesis (Answer + Path + Evidence) |
| `pages/Audit.tsx` & `pages/Settings.tsx` | Action logs and system runtime specs |
