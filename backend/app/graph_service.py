from __future__ import annotations

from typing import Optional

import networkx as nx
from sqlalchemy.orm import Session

from app.models import Entity, Relationship

METRIC_HELP = {
    "degree": "Count of direct network connections. Higher means more immediate associates.",
    "betweenness": "How often this entity sits on shortest paths between others. Useful for spotting bridges.",
    "pagerank": "Relative influence if association is treated as a vote of connectedness. Not a criminality score.",
}


def load_graph(db: Session, case_id: Optional[int] = None) -> nx.Graph:
    graph = nx.Graph()
    entity_query = db.query(Entity)
    rel_query = db.query(Relationship)
    if case_id is not None:
        entity_query = entity_query.filter(Entity.case_id == case_id)
        rel_query = rel_query.filter(Relationship.case_id == case_id)
    for entity in entity_query.all():
        graph.add_node(
            entity.id,
            name=entity.name,
            entity_type=entity.entity_type,
            community=entity.community,
            summary=entity.summary,
        )
    for rel in rel_query.all():
        if rel.source_id in graph and rel.target_id in graph:
            graph.add_edge(
                rel.source_id,
                rel.target_id,
                id=rel.id,
                rel_type=rel.rel_type,
                description=rel.description,
                occurred_on=rel.occurred_on,
                weight=rel.weight,
            )
    return graph


def entity_payload(entity: Entity, metrics: Optional[dict] = None) -> dict:
    data = {
        "id": entity.id,
        "name": entity.name,
        "entity_type": entity.entity_type,
        "community": entity.community,
        "summary": entity.summary,
        "location_label": entity.location_label,
        "case_id": entity.case_id,
    }
    if metrics and entity.id in metrics:
        data["metrics"] = metrics[entity.id]
    return data


def _pagerank_pure(graph: nx.Graph, alpha: float = 0.85, max_iter: int = 100, tol: float = 1e-6) -> dict:
    """Pure-Python power-iteration PageRank — no scipy/numpy required."""
    nodes = list(graph.nodes())
    n = len(nodes)
    if n == 0:
        return {}
    rank: dict = {node: 1.0 / n for node in nodes}
    dangling_nodes = [node for node in nodes if graph.degree(node) == 0]
    for _ in range(max_iter):
        prev = rank.copy()
        dangling_sum = alpha * sum(prev[node] for node in dangling_nodes) / n
        for node in nodes:
            nbrs = list(graph.neighbors(node))
            contributed = sum(prev[nbr] / graph.degree(nbr) for nbr in nbrs)
            rank[node] = alpha * contributed + dangling_sum + (1.0 - alpha) / n
        err = sum(abs(rank[node] - prev[node]) for node in nodes)
        if err < n * tol:
            break
    return rank


def compute_metrics(graph: nx.Graph) -> dict:
    if graph.number_of_nodes() == 0:
        return {}
    degree = nx.degree_centrality(graph)
    betweenness = nx.betweenness_centrality(graph)
    pagerank = _pagerank_pure(graph)
    communities: dict = {}
    try:
        for index, members in enumerate(nx.community.greedy_modularity_communities(graph)):
            for node_id in members:
                communities[node_id] = f"detected-{index + 1}"
    except Exception:
        pass
    metrics: dict = {}
    for node_id in graph.nodes:
        metrics[node_id] = {
            "degree": round(degree.get(node_id, 0), 4),
            "betweenness": round(betweenness.get(node_id, 0), 4),
            "pagerank": round(pagerank.get(node_id, 0), 6),
            "detected_community": communities.get(node_id, ""),
            "explanations": METRIC_HELP,
        }
    return metrics


def shortest_path_payload(graph: nx.Graph, source_id: str, target_id: str) -> dict:
    if source_id not in graph or target_id not in graph:
        return {"found": False, "reason": "One or both entities are not in the graph.", "nodes": [], "edges": []}
    try:
        node_ids = nx.shortest_path(graph, source_id, target_id)
    except nx.NetworkXNoPath:
        return {
            "found": False,
            "reason": "No relationship path was found between these entities in the current graph.",
            "nodes": [],
            "edges": [],
        }
    edges = []
    for left, right in zip(node_ids, node_ids[1:]):
        data = graph.edges[left, right]
        edges.append(
            {
                "id": data.get("id"),
                "source": left,
                "target": right,
                "rel_type": data.get("rel_type"),
                "description": data.get("description"),
                "occurred_on": data.get("occurred_on"),
            }
        )
    nodes = [
        {
            "id": node_id,
            "name": graph.nodes[node_id].get("name"),
            "entity_type": graph.nodes[node_id].get("entity_type"),
        }
        for node_id in node_ids
    ]
    return {"found": True, "reason": None, "nodes": nodes, "edges": edges}


def neighborhood(graph: nx.Graph, entity_id: str, hops: int = 1) -> dict:
    if entity_id not in graph:
        return {"nodes": [], "edges": []}
    nodes = {entity_id}
    frontier = {entity_id}
    for _ in range(hops):
        nxt = set()
        for node_id in frontier:
            nxt.update(graph.neighbors(node_id))
        nodes.update(nxt)
        frontier = nxt
    edges = []
    for left, right, data in graph.edges(data=True):
        if left in nodes and right in nodes:
            edges.append(
                {
                    "id": data.get("id"),
                    "source": left,
                    "target": right,
                    "rel_type": data.get("rel_type"),
                    "description": data.get("description"),
                }
            )
    node_payload = [
        {
            "id": node_id,
            "name": graph.nodes[node_id].get("name"),
            "entity_type": graph.nodes[node_id].get("entity_type"),
        }
        for node_id in nodes
    ]
    return {"nodes": node_payload, "edges": edges}


def top_entities(metrics: dict, graph: nx.Graph, key: str = "betweenness", limit: int = 8) -> list:
    ranked = sorted(metrics.items(), key=lambda item: item[1].get(key, 0), reverse=True)[:limit]
    rows = []
    for node_id, values in ranked:
        rows.append(
            {
                "id": node_id,
                "name": graph.nodes[node_id].get("name"),
                "entity_type": graph.nodes[node_id].get("entity_type"),
                "metric": key,
                "value": values.get(key),
                "explanation": METRIC_HELP.get(key),
            }
        )
    return rows
