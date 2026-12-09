# NETRA QA Report

## Environment

- OS: Windows
- Python: 3.14.7 (`backend/.venv`)
- Node: npm/Vite frontend toolchain
- Database: SQLite (`backend/netra.db`), seeded synthetic dataset
- Browser: Chromium via Playwright
- Frontend: React 18, Vite 6.4.3, Cytoscape.js
- Backend: FastAPI, Uvicorn, NetworkX
- Live URLs: `http://127.0.0.1:5173` and `http://127.0.0.1:8000`

## Tests Run

- Backend unit/integration suite: `backend/.venv/Scripts/pytest.exe -v`
- Frontend E2E suite: `frontend/npm.cmd run test:e2e`
- Manual browser route sweep: Dashboard, Cases, Entities, Graph Explorer, Evidence, Copilot, Audit Logs, Settings
- Manual authentication, refresh, sign-out, invalid login, unsupported Copilot query, graph search, path discovery, evidence verification, and mobile viewport checks

## Passed

- 7/7 backend tests passed.
- 6/6 Playwright tests passed.
- Valid login, invalid login, refresh persistence, sign-out, and protected-route redirect passed.
- Dashboard loaded the seeded graph and synthetic-data warning.
- Arjun Malhotra to Kavita Sen shortest path was calculated and highlighted.
- Graph Explorer path now displays five supporting evidence records.
- Entity search/locate and Cytoscape rendering passed.
- Normal SHA-256 verification passed; integrity drill mismatch was detected.
- Grounded Copilot returned the real path and evidence; unsupported entities returned no path and no evidence.
- Mobile dashboard at 390x844 had no horizontal overflow.
- Neo-brutalist Dashboard loaded live with the network snapshot, key discoveries, discovery engine, and recent evidence sections.
- Neo-brutalist Graph Explorer loaded live with the full graph field, lower discovery dock, selected-entity intelligence state, and path-bound evidence links.
- Responsive navigation drawer opened at 390x844 and Graph Explorer stacked its graph and intelligence dock without runtime errors.
- No JavaScript page errors or failed application requests were observed during the route sweep.

## Failed

- None in the final focused and full test results.

## Bugs Found

### P2: Graph Explorer omitted path evidence

- Reproduction: Log in, open Graph Explorer, select Arjun Malhotra and Kavita Sen, then choose Find shortest path.
- Root cause: The graph route only matched evidence by `relationship_id`; these path edges are supported by records linked through endpoint entity IDs.
- Fix: Added path evidence binding by relationship IDs or linked entity IDs in `backend/app/routers/graph.py`.
- Regression: Added `test_arjun_kavita_path_binds_supporting_evidence`.
- Retest: Backend 7/7 and live Graph Explorer path check passed; five records are shown.

### P2: Dashboard entity selection cleared the evidence ledger

- Reproduction: Log in, open Dashboard, locate Arjun Malhotra, and inspect the Supporting Evidence Ledger.
- Root cause: The Dashboard filtered evidence by `entity_ids_csv`, but the evidence list endpoint did not return that field.
- Fix: Added `entity_ids_csv` to the `/api/evidence` list response so entity-scoped ledger filtering uses the same stored links as the Entity dossier.
- Retest: Arjun Malhotra now shows the two bound evidence records in the Dashboard ledger.

## UI Issues

- React Router emits two upgrade warnings for future v7 flags.
- Cytoscape emits a custom wheel-sensitivity warning. It is non-blocking but should be reviewed for varied hardware.
- The first frontend launch command using `npm` was blocked by the local PowerShell execution policy; `npm.cmd` works.

## Security Issues

- No exposed API key was found in the inspected source or live frontend.
- JWT-protected API routes rejected invalid credentials and unauthenticated navigation was redirected to login.
- Copilot fallback remained grounded and did not invent a path or evidence for unknown entities.
- Demo credentials and the development secret are intentionally present for this synthetic PoC; production deployment must override them with environment secrets and remove demo credential disclosure.

## Performance Issues

- No graph freeze, repeated failing request, or visible layout failure was observed with the seeded dataset.
- Copilot and graph requests completed within the browser test timeouts.
- The dataset is small; large-network performance remains unverified.

## Viewport Verification

- Verified live at 1920x1080: root width 1904.7px (scrollbar-adjusted), 238px navigation, 1666.7px main.
- Verified live at 1440x900: root width 1424.7px (scrollbar-adjusted), 238px navigation, 1186.7px main.
- Verified live at 1280x720: root width 1264.7px (scrollbar-adjusted), 238px navigation, 1026.7px main.
- Verified live at 390x844: root width 374.7px (scrollbar-adjusted), no horizontal overflow after the Graph Explorer header fix.
- No fixed 360px/375px application width was found; document width matched the root at every check.
- Explicit `width: 100%`, `min-width: 0`, and `minmax(0, 1fr)` sizing now document and harden the root layout contract.

## Final Status

**PASS WITH MINOR ISSUES**

The SIH demo workflow is ready for the synthetic local demonstration with the rebuilt neo-brutalist frontend. Remaining items are warning cleanup, production secret/configuration hardening, and scale testing beyond the seeded dataset.

## Exact Live-Demo Workflow

1. Open `http://127.0.0.1:5173/login`.
2. Sign in with `investigator` / `investigator123`.
3. On Dashboard, select Arjun Malhotra and Kavita Sen in Find Connection and choose FIND PATH.
4. Confirm the highlighted path and Supporting Evidence records.
5. Open a record and choose Verify evidence; confirm SHA-256 integrity.
6. Open the integrity drill record and confirm Integrity mismatch.
7. Open Investigation Copilot and ask: `How is Arjun Malhotra connected to Kavita Sen?`
8. Confirm the grounded answer, path, and evidence sections.
9. Open Audit Logs, then return to Dashboard and refresh.
