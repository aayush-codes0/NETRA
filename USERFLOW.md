# USERFLOW.md — Investigator Workflows

## Primary Investigation Journey (SIH Demo Flow)

1. **Sign In**:
   - `investigator` / `investigator123` (or supervisor/admin).
   - Lands immediately on the **Investigation Workspace** (Dashboard).

2. **Network Exploration**:
   - The **Network Snapshot** appears immediately in a large framed graph field.
   - Toggle `Community Color` to observe two distinct clusters (Harbor Freight cluster and Inland Logistics cluster).
   - Inspect the right panel: observe **Identified Coordination Bridges** ranked by betweenness centrality (`Horizon Trade Services`, `Priya Nair`).

3. **Entity Intelligence Inspection**:
   - Click **Arjun Malhotra** on the graph canvas.
   - Unrelated nodes dim; 1-hop associates illuminate.
   - Right panel opens **Entity Intelligence Dossier** showing degree/betweenness/PageRank metrics, associates, and linked evidence records.

4. **Connection Discovery (A → Z)**:
    - In the Discovery Engine, select `From: Arjun Malhotra` → `To: Kavita Sen`.
    - Click `[ FIND PATH ]`.
    - The graph dims unrelated nodes and highlights the actual shortest path in yellow.
    - The discovery band reports the computed relationship count and bound supporting records.
    - Open evidence or continue directly into Copilot from the finding.

5. **Cryptographic Evidence Verification**:
   - Click `Inspect` on a bound evidence record.
   - Click `[ Verify evidence ]` → observe `✓ Integrity verified — SHA-256 matches`.
   - Inspect the labeled drill record → observe `⚠ Integrity mismatch` (demonstrating tamper detection).

6. **Investigation Copilot Reasoning**:
   - Click `Reason in Copilot` from the path dossier or navigate to `/copilot`.
   - Query: *"How is Arjun Malhotra connected to Kavita Sen?"*
   - Copilot returns a grounded 3-part synthesis:
     1. Grounded Analytical Answer
     2. Discovered Network Path
     3. Bound Supporting Evidence Dossier

7. **Supervisor Audit Review**:
   - Switch to `/audit` to review the chronological operator log of logins, views, graph expansions, and evidence verifications.

## Interface Navigation Update

- Dashboard and Graph Explorer now share a canvas-first layout with a compact intelligence rail.
- The rail changes state from active investigation to entity intelligence or connection discovery, keeping the next action visible without stacking unrelated dashboards.
- On tablet and mobile widths, the navigation rail opens as a drawer and the intelligence panel moves below the graph.
- The neo-brutalist interface uses numbered navigation, large editorial headings, thick structural rules, and hard-shadow investigation blocks.

## QA Verification

The complete local demo flow, including Dashboard refresh, passed live Chromium testing on 2026-08-26. Unsupported Copilot entities return no path and no evidence. See [QA_REPORT.md](QA_REPORT.md).
