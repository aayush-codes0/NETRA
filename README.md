# NETRA — Network & Entity Tracking for Risk Analysis

**Smart India Hackathon Problem Statement 26189** — AI-Powered Criminal Network Analysis System (Academic Prototype)

NETRA is an end-to-end investigation and network intelligence prototype that converts unstructured multi-format documents into a verified, interactive entity-relationship graph with human-in-the-loop review, role-based access control, cryptographic evidence verification, and a fact-grounded investigation copilot.

> **Disclaimer:** All cases, people, organizations, locations, equipment, and documents in this repository are **synthetic datasets** created for academic demonstration. NETRA is an analytical decision-support tool, not an automated accusation engine.

---

## Key Features

1. **Dashboard (`/dashboard`)**
   - Live database KPIs (Cases, Documents, Graph Entities, Extracted Mentions, Relationships).
   - Entity category distribution, document processing breakdown, recent activity log, and interactive network preview.

2. **Case Management (`/cases`, `/cases/:id`)**
   - Full CRUD (create, edit title/summary/status, inspect details, delete with confirmation) with strict case-level data isolation.
   - Case Detail view displays linked entities, timeline events, supporting evidence, and uploaded documents.

3. **Interactive Network Graph (`/graph`)**
   - **Cytoscape.js Visualization:** Color- and shape-coded entity types (`person`, `organization`, `location`, `equipment`, `identifier`, `event`, `transaction`, `case`), category filter pills, case filter, relationship filter, label toggle, zoom/fit/reset, and fullscreen mode.
   - **Layouts & Sizing:** Force-Directed (COSE), Circular, and Hierarchical (Breadthfirst) layouts, plus node scaling by **Uniform Size**, **Most Connected**, or **Bridge Role**.
   - **Key Figures & 1-Hop Focus:** Plain-English **Key Figures** panel highlighting bridge entities and top hubs, **Entity Details** showing exact link count (`CONNECTIONS`), **NETWORK ROLE** (`Bridge`, `Key Hub`, `Connected`, `Leaf`), and **CLUSTER**, plus one-click **1-Hop Focus**.
   - **Shortest Path Discovery:** NetworkX Breadth-First Search (`nx.shortest_path`) highlights the shortest chain between any two entities with linked evidence.

4. **Document Ingestion (`/documents`)**
   - Supports `.txt`, selectable-text `.pdf` (`pypdf`), `.csv`, `.docx` (`python-docx`), `.json`, and direct text input (with file-type/size validation and explicit target case selection).
   - Includes downloadable sample files from `sample_datasets/` and text preview.

5. **Transparent NLP Extraction (`/nlp`)**
   - 5-stage deterministic `rule-based-ner` pipeline:
     1. Text normalization
     2. Abbreviation-aware sentence segmentation
     3. Pattern & lexicon NER across 6 categories (`person`, `organization`, `location`, `date`, `equipment`, `identifier`)
     4. Duplicate consolidation (`difflib.SequenceMatcher`)
     5. Sentence co-occurrence relationship linking

6. **Human-in-the-Loop Extraction Review (`/review`)**
   - Review extracted mentions filtered by **Case**, **Status**, and **Document** before committing to the graph.
   - **View Doc** modal displays the full source document with all mentions of the entity highlighted.
   - Supports **Approve**, **Correct** (text/category), **Reject**, **Approve All Pending**, and **Save Approved to Graph**.

7. **Entity Directory & Cross-Case Explorer (`/entities`, `/entities/:id`)**
   - Filter entities by category or name, or use the **Cross-Case & Date Explorer** (`GET /api/explore`) to select any person/entity or date range (`Exact Date`, `From Date`, `To Date`) and inspect all matching cases, relationships, events, and evidence.
   - Entity Dossier (`/entities/:id`) displays centrality metrics, **Cases involved in**, **Timeline events**, associates, and evidence.

8. **Evidence Ledger (`/evidence`, `/evidence/:id`)**
   - Canonical JSON **SHA-256** integrity verification (`POST /api/evidence/{id}/verify`) with constant-time digest comparison and a built-in integrity drill demonstrating tamper detection.

9. **AI Investigation Copilot (`/copilot`)**
   - Answers natural-language questions (including partial entity names, single-entity lookups, case summaries, and evidence keyword searches) grounded strictly in retrieved graph paths and evidence records—using **Groq (`llama-3.1-8b-instant`)** when configured or a deterministic graph-retrieval fallback.
   - **Open in Network Graph** jumps directly to `/graph` with the discovered path highlighted.

10. **Reports & Evaluation (`/reports`)**
    - Live **Precision**, **Recall**, **F1-Score**, and per-category evaluation metrics computed against the ground-truth benchmark (`94.7%` Precision, `100.0%` Recall, `97.3%` F1-Score), with **CSV** and **PDF** report exports.

11. **Role-Based Access Control (RBAC) & Audit Logs (`/audit`, `/settings`)**
    - **`investigator`:** Full investigation, ingestion, NLP, review, graph, copilot, evidence, and reports access.
    - **`supervisor`:** Everything `investigator` can do + **Audit Logs** (`/audit`) and **Delete Case**.
    - **`admin`:** Everything `supervisor` can do + **Delete Document** and **Dataset Administration** (`/settings`).

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Cytoscape.js, Lucide Icons
- **Backend:** FastAPI, SQLAlchemy 2.0.52, NetworkX 3.4.2, python-jose (HS256 JWT), pypdf, python-docx
- **Database:** SQLite (`backend/netra.db`)
- **AI:** Groq (`llama-3.1-8b-instant`) or deterministic grounded fallback
- **Testing:** pytest (backend), Playwright Chromium (E2E)

---

## Project Structure

```text
NETRA-main/
├── backend/
│   ├── app/
│   │   ├── ai/                 # Copilot grounding, Groq & fallback providers
│   │   ├── routers/            # auth, workspace, graph, documents, nlp, evidence, copilot, reports, ops
│   │   ├── auth.py             # PBKDF2 hashing, JWT, require_roles RBAC
│   │   ├── document_service.py # TXT, PDF, CSV, DOCX, JSON text extraction
│   │   ├── graph_service.py    # NetworkX metrics, PageRank, communities, BFS shortest path
│   │   ├── integrity.py        # SHA-256 canonical JSON verification
│   │   ├── nlp_service.py      # 5-stage rule-based NER + benchmark evaluation
│   │   ├── models.py           # SQLAlchemy ORM models
│   │   └── reseed.py           # Reset & seed clean demo database
│   └── tests/                  # pytest suite (graph, integrity, copilot, workflow & RBAC)
├── frontend/
│   ├── src/pages/              # Dashboard, Cases, GraphExplorer, DocumentIngestion, NlpWorkspace,
│   │                           # ExtractionReview, Entities, EntityDetail, Evidence, Copilot, Reports, Audit, Settings
│   └── tests/                  # Playwright E2E tests
├── sample_datasets/            # Sample .txt, .csv, .json, .pdf, .docx investigation files
├── NETRA_Mini_Project_Review_2.pptx
└── NETRA_Mini_Project_Review_2.html
```

---

## Setup & Running (Windows PowerShell)

### 1. Reseed Clean Database (Optional)
```powershell
cd backend
.\.venv\Scripts\python.exe -m app.reseed
```

### 2. Start Backend (`http://127.0.0.1:8000`)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8000
```

### 3. Start Frontend (`http://localhost:5173`)
```powershell
cd frontend
powershell -ExecutionPolicy Bypass -Command "npm run dev"
```

---

## Demo Accounts

| Role | Username | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Investigator** | `investigator` | `investigator123` | Analysis, cases, upload/NLP, review, graph, copilot, evidence, reports |
| **Supervisor** | `supervisor` | `supervisor123` | Investigator + Audit Logs + Delete Case |
| **Admin** | `admin` | `admin123` | Supervisor + Delete Document + Dataset Administration |

---

## Automated Testing & Verification

### Backend Tests (`8 passed`)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
Covers graph shortest-path & evidence binding, betweenness centrality, SHA-256 verification/tamper drill, copilot factual grounding, RBAC enforcement (`403`/`200`), and CSV/PDF report exports.

### Frontend Production Build
```powershell
cd frontend
npm.cmd run build
```

---

## Sample Datasets (`sample_datasets/`)

- `missing_lab_equipment.txt`
- `inventory_discrepancies.csv`
- `delivery_manifest_conflict.json`
- `administrative_audit_report.pdf`
- `vendor_audit_memo.docx`

---

## Presentation Files

- **Browser Presentation (works without PowerPoint):** `NETRA_Mini_Project_Review_2.html`
- **PowerPoint Deck:** `NETRA_Mini_Project_Review_2.pptx`
