import cytoscape from "cytoscape";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api } from "../api";

type Node = {
  id: string;
  name: string;
  entity_type: string;
  community: string;
  summary?: string;
  location_label?: string;
  case_id?: number | null;
  metrics?: { degree?: number; betweenness?: number; pagerank?: number; detected_community?: string };
};
type Edge = { id: string; source: string; target: string; rel_type: string; description: string; occurred_on?: string };
type Graph = { nodes: Node[]; edges: Edge[]; dataset_label: string };
type CaseItem = { id: number; case_code: string; title: string };
type Path = {
  found: boolean;
  reason?: string | null;
  nodes: { id: string; name: string }[];
  edges: { id: string; rel_type?: string; description?: string }[];
  evidence: { id: string; title: string }[];
};

const CATEGORY_META: Record<string, { color: string; shape: string; label: string }> = {
  person: { color: "#2563eb", shape: "ellipse", label: "Person" },
  organization: { color: "#0d9488", shape: "round-rectangle", label: "Organization" },
  location: { color: "#d97706", shape: "diamond", label: "Location" },
  equipment: { color: "#4f46e5", shape: "hexagon", label: "Equipment" },
  identifier: { color: "#475569", shape: "barrel", label: "Identifier" },
  event: { color: "#7c3aed", shape: "triangle", label: "Event" },
  transaction: { color: "#dc2626", shape: "rectangle", label: "Transaction" },
  case: { color: "#0f172a", shape: "vee", label: "Case" },
};

type LayoutName = "cose" | "circle" | "breadthfirst";

export default function GraphExplorer() {
  const graphEl = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [params] = useSearchParams();

  const [cases, setCases] = useState<CaseItem[]>([]);
  const [caseId, setCaseId] = useState<string>(params.get("case_id") || "");
  const [data, setData] = useState<Graph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState<Node | null>(null);
  const [path, setPath] = useState<Path | null>(null);
  const [search, setSearch] = useState("");
  const [activeCategories, setActiveCategories] = useState<string[]>(Object.keys(CATEGORY_META));
  const [relType, setRelType] = useState("");
  const [layoutName, setLayoutName] = useState<LayoutName>("cose");
  const [showEdgeLabels, setShowEdgeLabels] = useState(true);
  const [sizeBy, setSizeBy] = useState<"uniform" | "degree" | "betweenness">("uniform");
  const [fullscreen, setFullscreen] = useState(false);

  const [source, setSource] = useState(params.get("source") || "");
  const [target, setTarget] = useState(params.get("target") || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<CaseItem[]>("/api/cases").then(setCases).catch(() => { });
  }, []);

  const loadGraphData = useCallback(() => {
    setLoading(true);
    setError("");
    const query = new URLSearchParams();
    if (caseId) query.set("case_id", caseId);
    if (relType) query.set("rel_type", relType);
    if (activeCategories.length > 0 && activeCategories.length < Object.keys(CATEGORY_META).length) {
      query.set("entity_types", activeCategories.join(","));
    } else if (activeCategories.length === 0) {
      setData({ nodes: [], edges: [], dataset_label: "SYNTHETIC INVESTIGATION DATA" });
      setLoading(false);
      return;
    }

    api<Graph>(`/api/graph?${query}`)
      .then((res) => {
        setData(res);
        setSelected(null);
        setPath(null);
        if (res.nodes.length >= 2) {
          setSource((prev) => (res.nodes.some((n) => n.id === prev) ? prev : res.nodes[0].id));
          setTarget((prev) => (res.nodes.some((n) => n.id === prev) ? prev : res.nodes[res.nodes.length - 1].id));
        }
        const focusId = params.get("focus");
        if (focusId) {
          const found = res.nodes.find((n) => n.id === focusId);
          if (found) setSelected(found);
        }
        const urlSrc = params.get("source");
        const urlTgt = params.get("target");
        if (urlSrc && urlTgt && res.nodes.some((n) => n.id === urlSrc) && res.nodes.some((n) => n.id === urlTgt)) {
          api<Path>(`/api/graph/path?source=${encodeURIComponent(urlSrc)}&target=${encodeURIComponent(urlTgt)}`)
            .then(setPath)
            .catch(() => { });
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [caseId, relType, activeCategories]);

  useEffect(() => {
    loadGraphData();
  }, [loadGraphData]);

  const getLayoutConfig = (name: LayoutName): cytoscape.LayoutOptions => {
    if (name === "circle") {
      return { name: "circle", animate: true, animationDuration: 300, padding: 50, avoidOverlap: true };
    }
    if (name === "breadthfirst") {
      return { name: "breadthfirst", directed: true, animate: true, animationDuration: 300, padding: 50, spacingFactor: 1.35, avoidOverlap: true };
    }
    return {
      name: "cose",
      animate: false,
      padding: 60,
      nodeRepulsion: () => 14000,
      idealEdgeLength: () => 115,
      edgeElasticity: () => 80,
      nodeOverlap: 24,
      gravity: 0.25,
    };
  };

  useEffect(() => {
    if (!graphEl.current || !data || data.nodes.length === 0) {
      if (cyRef.current) {
        cyRef.current.destroy();
        cyRef.current = null;
      }
      return;
    }

    const cy = cytoscape({
      container: graphEl.current,
      elements: [
        ...data.nodes.map((node) => ({ data: { ...node, label: node.name } })),
        ...data.edges.map((edge) => ({ data: { ...edge, label: edge.rel_type } })),
      ],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            color: "#0f172a",
            "font-size": 11,
            "font-family": "Inter, sans-serif",
            "font-weight": 600,
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-wrap": "wrap",
            "text-max-width": "115px",
            "text-background-color": "#ffffff",
            "text-background-opacity": 0.9,
            "text-background-padding": "3px",
            "text-background-shape": "roundrectangle",
            "background-color": (ele: cytoscape.NodeSingular) => CATEGORY_META[ele.data("entity_type")]?.color || "#475569",
            shape: (ele: cytoscape.NodeSingular) => (CATEGORY_META[ele.data("entity_type")]?.shape as cytoscape.Css.NodeShape) || "ellipse",
            width: (ele: cytoscape.NodeSingular) => {
              if (sizeBy === "degree") return 24 + Math.min(ele.connectedEdges().length * 4, 28);
              if (sizeBy === "betweenness") return 24 + Math.min((ele.data("metrics")?.betweenness || 0) * 80, 28);
              return 30;
            },
            height: (ele: cytoscape.NodeSingular) => {
              if (sizeBy === "degree") return 24 + Math.min(ele.connectedEdges().length * 4, 28);
              if (sizeBy === "betweenness") return 24 + Math.min((ele.data("metrics")?.betweenness || 0) * 80, 28);
              return 30;
            },
            "border-width": 2,
            "border-color": "#ffffff",
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.8,
            "line-color": "#94a3b8",
            "target-arrow-color": "#64748b",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: showEdgeLabels ? "data(label)" : "",
            "font-size": 8,
            color: "#334155",
            "font-family": "JetBrains Mono, monospace",
            "text-background-color": "#f8fafc",
            "text-background-opacity": 0.85,
            "text-background-padding": "2px",
            "text-rotation": "autorotate",
          },
        },
        { selector: ".dimmed", style: { opacity: 0.16 } },
        { selector: ".highlighted", style: { opacity: 1, "border-color": "#0f172a", "border-width": 3.5 } },
        { selector: ".path", style: { opacity: 1, "background-color": "#f59e0b", "border-color": "#0f172a", "border-width": 3.5, width: 36, height: 36 } },
        { selector: "edge.path", style: { width: 4, "line-color": "#d97706", "target-arrow-color": "#d97706" } },
      ],
      layout: getLayoutConfig(layoutName),
      minZoom: 0.2,
      maxZoom: 3.5,
      wheelSensitivity: 0.25,
    });

    cy.on("tap", "node", (event) => {
      const node = data.nodes.find((item) => item.id === event.target.id()) || null;
      setSelected(node);
      setPath(null);
      const neighborhood = event.target.neighborhood().add(event.target);
      cy.elements().removeClass("path highlighted").addClass("dimmed");
      neighborhood.removeClass("dimmed").addClass("highlighted");
    });

    cy.on("tap", (event) => {
      if (event.target === cy) {
        setSelected(null);
        setPath(null);
        cy.elements().removeClass("dimmed highlighted path");
      }
    });

    const focus = params.get("focus");
    if (focus) {
      const element = cy.getElementById(focus);
      if (element.length) {
        element.select();
        cy.center(element);
        setSelected(data.nodes.find((node) => node.id === focus) || null);
      }
    }

    cyRef.current = cy;
    return () => {
      cy.destroy();
    };
  }, [data, layoutName, params, showEdgeLabels, sizeBy]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.style()
      .selector("edge")
      .style("label", showEdgeLabels ? "data(label)" : "")
      .update();
  }, [showEdgeLabels]);

  const relTypes = useMemo(() => (data ? Array.from(new Set(data.edges.map((e) => e.rel_type))).sort() : []), [data]);

  const linkCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of data?.edges || []) {
      map[e.source] = (map[e.source] || 0) + 1;
      map[e.target] = (map[e.target] || 0) + 1;
    }
    return map;
  }, [data]);

  const keyFigures = useMemo(() => {
    if (!data?.nodes || data.nodes.length === 0) return [];
    const seen = new Set<string>();
    const items: { node: Node; roleLabel: string; badge: string }[] = [];

    const bridges = [...data.nodes]
      .filter((n) => (n.metrics?.betweenness ?? 0) > 0)
      .sort((a, b) => (b.metrics?.betweenness ?? 0) - (a.metrics?.betweenness ?? 0))
      .slice(0, 3);
    for (const n of bridges) {
      seen.add(n.id);
      const cnt = linkCountMap[n.id] || 0;
      items.push({
        node: n,
        roleLabel: "Bridges groups",
        badge: `${cnt} ${cnt === 1 ? "link" : "links"}`,
      });
    }

    const hubs = [...data.nodes]
      .filter((n) => !seen.has(n.id) && (linkCountMap[n.id] || 0) > 0)
      .sort((a, b) => (linkCountMap[b.id] || 0) - (linkCountMap[a.id] || 0))
      .slice(0, 5 - items.length);
    for (const n of hubs) {
      const cnt = linkCountMap[n.id] || 0;
      items.push({
        node: n,
        roleLabel: "Most connected",
        badge: `${cnt} ${cnt === 1 ? "link" : "links"}`,
      });
    }
    return items;
  }, [data, linkCountMap]);

  function focusNode(nodeId: string) {
    const node = data?.nodes.find((item) => item.id === nodeId);
    const cy = cyRef.current;
    if (!node || !cy) return;
    const ele = cy.getElementById(node.id);
    if (!ele.length) return;
    setSelected(node);
    setPath(null);
    const neigh = ele.neighborhood().add(ele);
    cy.elements().removeClass("path highlighted").addClass("dimmed");
    neigh.removeClass("dimmed").addClass("highlighted");
    cy.animate({ fit: { eles: neigh, padding: 60 }, duration: 280 });
  }

  function toggleCategory(cat: string) {
    setActiveCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  function zoomBy(factor: number) {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  function resetView() {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().removeClass("dimmed highlighted path");
    cy.fit(undefined, 45);
    setSelected(null);
    setPath(null);
  }

  function locate() {
    const node = data?.nodes.find((item) => item.name.toLowerCase().includes(search.toLowerCase().trim()));
    const cy = cyRef.current;
    if (!node || !cy) return;
    const element = cy.getElementById(node.id);
    cy.center(element);
    cy.zoom(1.6);
    setSelected(node);
    setPath(null);
    const neighborhood = element.neighborhood().add(element);
    cy.elements().removeClass("path highlighted").addClass("dimmed");
    neighborhood.removeClass("dimmed").addClass("highlighted");
  }

  async function findPath() {
    if (!source || !target) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<Path>(`/api/graph/path?source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}`);
      setPath(result);
      const cy = cyRef.current;
      if (!cy) return;
      cy.elements().removeClass("highlighted path").addClass("dimmed");
      if (result.found) {
        const focus = cy.collection();
        result.nodes.forEach((node) => {
          const item = cy.getElementById(node.id);
          item.removeClass("dimmed").addClass("path");
          focus.merge(item);
        });
        result.edges.forEach((edge) => {
          const item = cy.getElementById(edge.id);
          item.removeClass("dimmed").addClass("path");
          focus.merge(item);
        });
        cy.fit(focus, 80);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Path discovery failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Network Analysis</span>
          <h1>Interactive Network Graph</h1>
          <p className="lede">
            Explore relationships across entities, filter by category or case, switch layouts, and trace shortest paths.
          </p>
        </div>
        <div className="row">
          <span className="chip accent">{data ? `${data.nodes.length} Nodes / ${data.edges.length} Edges` : "Loading..."}</span>
          <button className="btn ghost sm" onClick={() => setFullscreen((f) => !f)}>
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {fullscreen ? "Exit Fullscreen" : "Fullscreen"}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="card" style={{ marginBottom: 16, padding: "12px 16px" }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
          <div className="row" style={{ gap: 6 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600, marginRight: 4 }}>Categories:</span>
            {Object.entries(CATEGORY_META).map(([key, meta]) => {
              const active = activeCategories.includes(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleCategory(key)}
                  className="chip"
                  style={{
                    cursor: "pointer",
                    background: active ? meta.color : "var(--surface-2)",
                    color: active ? "#ffffff" : "var(--muted)",
                    borderColor: active ? meta.color : "var(--border)",
                  }}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <select aria-label="Filter by case" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              <option value="">All Cases</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_code} — {c.title.slice(0, 28)}
                </option>
              ))}
            </select>
            <select aria-label="Filter by relationship" value={relType} onChange={(e) => setRelType(e.target.value)}>
              <option value="">All Relationships</option>
              {relTypes.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select aria-label="Graph layout" value={layoutName} onChange={(e) => setLayoutName(e.target.value as LayoutName)}>
              <option value="cose">Force-Directed Layout</option>
              <option value="circular" disabled style={{ display: "none" }}>Circular</option>
              <option value="circle">Circular Layout</option>
              <option value="breadthfirst">Hierarchical Layout</option>
            </select>
          </div>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className={`graph-workspace ${fullscreen ? "fullscreen" : ""}`}>
        {/* Main Canvas */}
        <div className="graph-canvas-card">
          <div className="graph-toolbar">
            <div className="row" style={{ gap: 6 }}>
              <input
                aria-label="Search entity"
                placeholder="Locate entity by name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && locate()}
                style={{ width: 210, minHeight: 32 }}
              />
              <button className="btn ghost sm" onClick={locate}>
                <Search size={13} /> Locate
              </button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <select
                aria-label="Scale nodes by centrality"
                value={sizeBy}
                onChange={(e) => setSizeBy(e.target.value as "uniform" | "degree" | "betweenness")}
                style={{ minHeight: 30, fontSize: 12 }}
              >
                <option value="uniform">Uniform Size</option>
                <option value="degree">Size: Most Connected</option>
                <option value="betweenness">Size: Bridge Role</option>
              </select>
              <button className="btn ghost sm" onClick={() => setShowEdgeLabels((v) => !v)} title="Toggle relationship labels">
                {showEdgeLabels ? <Eye size={13} /> : <EyeOff size={13} />}
                {showEdgeLabels ? "Labels On" : "Labels Off"}
              </button>
              <button className="btn ghost sm" onClick={() => zoomBy(1.25)} aria-label="Zoom in" title="Zoom in">
                <ZoomIn size={14} />
              </button>
              <button className="btn ghost sm" onClick={() => zoomBy(0.8)} aria-label="Zoom out" title="Zoom out">
                <ZoomOut size={14} />
              </button>
              <button className="btn ghost sm" onClick={resetView} title="Reset and fit to screen">
                <RotateCcw size={13} /> Fit / Reset
              </button>
              {fullscreen && (
                <button className="btn sm" onClick={() => setFullscreen(false)}>
                  <Minimize2 size={13} /> Close
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="empty" style={{ height: 580, display: "grid", placeItems: "center", border: "none" }}>
              Loading network graph...
            </div>
          ) : !data || data.nodes.length === 0 ? (
            <div className="empty" style={{ height: 580, display: "grid", placeItems: "center", border: "none" }}>
              <div>
                <p style={{ fontWeight: 600, marginBottom: 6 }}>No entities match the current filters.</p>
                <button className="btn ghost sm" onClick={() => { setCaseId(""); setRelType(""); setActiveCategories(Object.keys(CATEGORY_META)); }}>
                  Reset Filters
                </button>
              </div>
            </div>
          ) : (
            <div ref={graphEl} id="cy" className="graph-container" />
          )}

          <div className="graph-legend">
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <span className="legend-item" key={key}>
                <i className="legend-dot" style={{ background: meta.color }} />
                {meta.label}
              </span>
            ))}
          </div>
        </div>

        {/* Side Details & Path Finder Panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="card">
            <h2>Entity Details</h2>
            {path ? (
              <div>
                <span className="chip gold" style={{ marginBottom: 8 }}>
                  {path.found ? `${path.edges.length} Hop Path Found` : "No Path Found"}
                </span>
                {path.found ? (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, margin: "10px 0" }}>
                      {path.nodes.map((n, idx) => (
                        <div key={n.id} className="evidence-item" style={{ padding: "6px 10px", fontSize: 13 }}>
                          <strong>{idx + 1}. {n.name}</strong>
                        </div>
                      ))}
                    </div>
                    {path.evidence.length > 0 && (
                      <div className="row" style={{ marginTop: 8 }}>
                        {path.evidence.slice(0, 2).map((ev) => (
                          <Link key={ev.id} className="btn ghost sm" to={`/evidence/${ev.id}`}>
                            {ev.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted" style={{ fontSize: 13 }}>{path.reason}</p>
                )}
              </div>
            ) : selected ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong style={{ fontSize: 16 }}>{selected.name}</strong>
                  <span
                    className="chip"
                    style={{
                      background: CATEGORY_META[selected.entity_type]?.color || "#475569",
                      color: "#fff",
                      borderColor: "transparent",
                    }}
                  >
                    {selected.entity_type}
                  </span>
                </div>
                <p className="muted" style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                  {selected.summary || "Entity in the current investigation graph."}
                </p>
                {selected.location_label && (
                  <div style={{ fontSize: 12 }}>
                    <span className="muted">Location: </span>
                    <strong>{selected.location_label}</strong>
                  </div>
                )}
                <div className="grid-3" style={{ gap: 8, background: "var(--surface-2)", padding: 10, borderRadius: 6 }}>
                  <div>
                    <div className="muted" style={{ fontSize: 10 }}>CONNECTIONS</div>
                    <strong className="mono">
                      {linkCountMap[selected.id] || 0} {(linkCountMap[selected.id] || 0) === 1 ? "link" : "links"}
                    </strong>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 10 }}>NETWORK ROLE</div>
                    <strong>
                      {(selected.metrics?.betweenness ?? 0) > 0.05
                        ? "Bridge"
                        : (linkCountMap[selected.id] || 0) >= 4
                        ? "Key Hub"
                        : (linkCountMap[selected.id] || 0) >= 2
                        ? "Connected"
                        : "Leaf"}
                    </strong>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 10 }}>CLUSTER</div>
                    <strong style={{ fontSize: 12 }}>
                      {selected.metrics?.detected_community || selected.community || "—"}
                    </strong>
                  </div>
                </div>
                <div className="row" style={{ marginTop: 4, flexWrap: "wrap", gap: 6 }}>
                  <Link className="btn sm" to={`/entities/${selected.id}`}>Open Dossier</Link>
                  <button type="button" className="btn ghost sm" onClick={() => focusNode(selected.id)}>
                    1-Hop Focus
                  </button>
                  <Link className="btn ghost sm" to={`/copilot?q=${encodeURIComponent(`Show connections around ${selected.name}`)}`}>
                    Ask Copilot
                  </Link>
                </div>
              </div>
            ) : (
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Click any node in the graph to inspect its attributes, centrality metrics, and neighborhood.
              </p>
            )}
          </div>

          <div className="card">
            <h2 style={{ margin: "0 0 8px" }}>Key Figures</h2>
            {keyFigures.length === 0 ? (
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>No connected figures in current view.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {keyFigures.map(({ node, roleLabel, badge }) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => focusNode(node.id)}
                    className="btn ghost sm"
                    style={{
                      justifyContent: "space-between",
                      width: "100%",
                      padding: "6px 10px",
                      textAlign: "left",
                      background: selected?.id === node.id ? "var(--surface-2)" : "transparent",
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      <strong>{node.name}</strong>
                      <span className="muted" style={{ fontSize: 11, marginLeft: 6 }}>· {roleLabel}</span>
                    </span>
                    <span className="mono chip" style={{ fontSize: 10 }}>
                      {badge}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2>Shortest Path Discovery</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label className="field">
                Source Entity
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  {data?.nodes.map((n) => (
                    <option key={n.id} value={n.id}>{n.name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Target Entity
                <select value={target} onChange={(e) => setTarget(e.target.value)}>
                  {data?.nodes.map((n) => (
                    <option key={n.id} value={n.id}>{n.name}</option>
                  ))}
                </select>
              </label>
              <button className="btn" onClick={findPath} disabled={busy || !data || data.nodes.length < 2}>
                {busy ? "Tracing Path..." : "Find Shortest Path"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
