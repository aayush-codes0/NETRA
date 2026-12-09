# MEMORY.md

## Current state

Investigator-first criminal network intelligence workspace:
- **Flagship Investigation Workspace**: Hero Network Graph (~58% viewport) + Context Dossier Panel (~42%) + Top Connection Discovery Engine + Bottom Cryptographic Evidence Ledger.
- **Backend**: FastAPI + SQLite + NetworkX graph engine with pure-Python PageRank fallback, SHA-256 integrity verification, and grounded Groq/deterministic fallback copilot.
- **Dataset**: Synthetic two-community criminal network linked by a genuine bridge entity (Arjun Malhotra ↔ Horizon Trade Services / Priya Nair ↔ Kavita Sen).

## Decisions

- **Hero Network Graph as Centrality**: Replaced generic KPI metric dashboard with a full-viewport interactive network graph and contextual dossier panel.
- **Connection Discovery Engine**: Direct A → Z shortest path discovery with gold highlight and dynamic evidence binding.
- **No Generic Dashboard/Cyberpunk Slop**: Clean, high-density, restrained investigative interface inspired by Palantir Gotham and Apple Keynote simplicity.
- **SQLite + NetworkX instead of Neo4j + PostgreSQL**: Laptop demo reliability while executing authentic graph algorithms.
- **Groq + Deterministic Fallback**: Grounded graph fact retrieval executes before language generation.
- **SHA-256 Integrity Verification**: Honest, tamper-evident cryptographic hashing without fake blockchain claims.
- **NETRA 2.0 UI hierarchy**: Canvas-first graph workspace, compact intelligence rail, and evidence/Copilot actions attached to discoveries rather than generic dashboard cards.
- **Neo-brutalist frontend rebuild**: Warm paper canvas, structural black ink, blue/lime/yellow meaning colors, oversized editorial type, numbered navigation, and a graph-first discovery dock.

## Milestones

- 2026-08-26: Initial PoC landed (FastAPI + SQLite + NetworkX + React).
- 2026-08-26: Complete architectural redesign into Investigator-First Criminal Network Intelligence Workspace.
- 2026-08-26: Live QA passed 7 backend and 6 browser tests; Graph Explorer now binds path evidence through relationship or endpoint entity links.
- 2026-08-27: Frontend workspace layer refreshed with responsive graph layout and collapsible mobile navigation; existing routes and API contracts preserved.
- 2026-08-27: Frontend UI layer rebuilt around Network, Discovery, Evidence, and Intelligence; Dashboard and Graph Explorer now use distinct graph-led compositions.
