# DESIGN.md — NETRA Design System & Workspace Architecture

## Design Philosophy

**Neo-brutalist investigative network intelligence**: editorial, high-contrast, direct, and built around the moment a relationship becomes legible.

NETRA is an **investigator workspace**, not a generic SaaS admin dashboard, not a cyberpunk UI, and not a ChatGPT clone.

> **"LESS UI. MORE MEANING."**

Every element on the screen exists for an investigative reason:
1. **Network Visualization** is the centerpiece (occupying ~58% of the workspace).
2. **Context Dossiers** update live with selection.
3. **Connections** are traced and highlighted on real data.
4. **Evidence** is cryptographically bound (SHA-256) and verifiable on demand.

---

## Palette & Theming

- **Paper canvas**: `#f1eee6` (warm off-white)
- **Structural ink**: `#111316` (thick borders and hard shadows)
- **Network blue**: `#1559d6` (primary interaction and graph focus)
- **Verified lime**: `#b8ed4a` (confirmed analytical state)
- **Discovery yellow**: `#ffd447` (active case and path findings)
- **Integrity warning orange**: `#ff734d` (drill and error states)

---

## Typography

- **UI Text & Labels**: DM Sans, with oversized editorial headings.
- **Entity IDs, Hashes & Paths**: Space Mono (fixed-width precision).

The UI uses square or lightly rounded blocks, thick ink borders, hard offset
shadows, numbered navigation, and asymmetrical sections. Cards are reserved for
real framed tools; most screens are built from open blocks, dividers, and panels.

---

## Core Layout: 3-Zone Workspace

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ TOP BAR: Active Case Identifier  │  Find Connection Toolbar  │  View Reset Controls    │
├───────────────┬──────────────────────────────────────────┬─────────────────────────────┤
│ COMPACT RAIL  │  HERO NETWORK GRAPH (58% Viewport)       │  INVESTIGATION CONTEXT &    │
│               │                                          │  ENTITY INTELLIGENCE        │
│ [Dashboard]   │  • Node types with distinct glyph colors │                             │
│ [Graph Lab]   │  • Community detection color schemes     │  [Multi-state]:             │
│ [Cases]       │  • Interactive 1-hop select + dimming    │  A. Active Case Overview    │
│ [Entities]    │  • Gold shortest path highlight          │  B. Entity Dossier & Metrics│
│ [Evidence]    │  • Floating search & locate overlay      │  C. Discovered Path Hops    │
│ [Copilot]     │                                          │                             │
│ [Audit]       │                                          │                             │
│ [Settings]    │                                          │                             │
├───────────────┴──────────────────────────────────────────┴─────────────────────────────┤
│ SUPPORTING EVIDENCE LEDGER & TIMELINE (Verified SHA-256 Records for current view)      │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## NETRA 2.0 Information Architecture

The interface now follows a clear investigation sequence instead of presenting
every dataset summary at once:

1. **Orient**: active case, synthetic-data status, and the network overview.
2. **Explore**: the graph occupies the primary surface; filters and locate controls stay compact.
3. **Inspect**: selecting an entity opens its intelligence rail with metrics, relationships, and next actions.
4. **Discover**: Find Connection turns a selected pair into a gold-highlighted path and bound evidence view.
5. **Verify and reason**: evidence inspection and Copilot remain one click from the discovery.

Graph Explorer is the hero screen: a large network field fills the viewport and
a lower dock holds Find Connection and the selected-entity intelligence state.
The Dashboard tells the same story in editorial order: case, network snapshot,
key discoveries, path discovery, and recent evidence. On narrow screens the rail
moves below the graph and the navigation becomes a collapsible drawer.

## Viewport Contract

The document root, app shell, and main region use `width: 100%` with
`min-width: 0`. The shell reserves only the navigation rail and gives the main
region `minmax(0, 1fr)`, preventing a desktop preview width from constraining
the application or creating an empty right-side viewport.

---

## Interactive State Behaviors

1. **Default State**:
   - Graph displays full synthetic network (34 entities, 48 relationships).
   - Right panel displays Active Investigation Dossier & identified high-betweenness bridge entities.
   - Bottom strip displays all active case evidence.

2. **Entity Selected**:
   - Selected node and its 1-hop neighbors/incident edges remain fully lit.
   - All unrelated nodes and edges dim to `opacity: 0.12`.
   - Right panel transitions to **Entity Intelligence Dossier** (centrality indicators, direct associates, linked cases, quick actions: Trace, Set as Path Source, Query Copilot).
   - Bottom strip filters dynamically to evidence mentioning the selected entity.

3. **Connection Discovered**:
   - Shortest path calculated via NetworkX.
   - Only path nodes and connecting edges are highlighted in **Gold (`#c4a35a`)**; all other nodes dim.
   - Graph smoothly fits/centers on the discovered path.
   - Right panel displays **Connection Discovered Breakdown** (step-by-step hops with relationship explanations).
   - Bottom strip filters dynamically to evidence bound to the path edges.

## Verified QA Notes

- Graph Explorer path results expose evidence linked by the discovered relationship or its endpoint entities.
- The seeded Arjun Malhotra to Kavita Sen path displays five supporting records.
