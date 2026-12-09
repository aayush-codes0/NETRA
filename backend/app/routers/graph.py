from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user
from app.database import get_db
from app.graph_service import compute_metrics, load_graph, neighborhood, shortest_path_payload, top_entities
from app.models import Entity, Evidence, Relationship, User

router = APIRouter(prefix="/api/graph", tags=["graph"])


def _evidence_for_path(db: Session, payload: dict) -> list[dict]:
    edge_ids = [edge["id"] for edge in payload.get("edges", []) if edge.get("id")]
    entity_ids = {
        entity_id
        for edge in payload.get("edges", [])
        for entity_id in (edge.get("source"), edge.get("target"))
        if entity_id
    }
    if not edge_ids and not entity_ids:
        return []

    rows = db.query(Evidence).all()
    matched = []
    for row in rows:
        linked_entities = set(row.entity_ids_csv.split(",")) if row.entity_ids_csv else set()
        if row.relationship_id in edge_ids or linked_entities & entity_ids:
            matched.append(
                {
                    "id": row.id,
                    "title": row.title,
                    "source_ref": row.source_ref,
                    "relationship_id": row.relationship_id,
                }
            )
    return matched


@router.get("")
def get_graph(
    entity_type: str | None = None,
    entity_types: str | None = None,
    rel_type: str | None = None,
    case_id: int | None = None,
    since: str | None = None,
    until: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    entity_query = db.query(Entity)
    rel_query = db.query(Relationship)
    if case_id is not None:
        entity_query = entity_query.filter(Entity.case_id == case_id)
        rel_query = rel_query.filter(Relationship.case_id == case_id)

    entities = entity_query.all()
    rels = rel_query.all()
    graph = load_graph(db, case_id=case_id)
    metrics = compute_metrics(graph)
    write_audit(db, user, "graph_view", f"case={case_id}" if case_id is not None else "full")

    allowed_types: set[str] | None = None
    if entity_types:
        allowed_types = {t.strip() for t in entity_types.split(",") if t.strip()}
    elif entity_type:
        allowed_types = {entity_type.strip()}

    nodes = []
    for entity in entities:
        if allowed_types is not None and entity.entity_type not in allowed_types:
            continue
        nodes.append(
            {
                "id": entity.id,
                "name": entity.name,
                "entity_type": entity.entity_type,
                "community": entity.community,
                "summary": entity.summary,
                "location_label": entity.location_label,
                "case_id": entity.case_id,
                "metrics": metrics.get(entity.id, {}),
            }
        )
    allowed = {node["id"] for node in nodes}
    edges = []
    for rel in rels:
        if rel.source_id not in allowed or rel.target_id not in allowed:
            continue
        if rel_type and rel.rel_type != rel_type:
            continue
        if since and rel.occurred_on and rel.occurred_on < since:
            continue
        if until and rel.occurred_on and rel.occurred_on > until:
            continue
        edges.append(
            {
                "id": rel.id,
                "source": rel.source_id,
                "target": rel.target_id,
                "rel_type": rel.rel_type,
                "description": rel.description,
                "occurred_on": rel.occurred_on,
            }
        )
    return {"dataset_label": "SYNTHETIC INVESTIGATION DATA", "nodes": nodes, "edges": edges}


@router.get("/analytics")
def analytics(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    graph = load_graph(db)
    metrics = compute_metrics(graph)
    write_audit(db, user, "graph_analytics", "centrality_communities")
    return {
        "key_entities_betweenness": top_entities(metrics, graph, "betweenness", 8),
        "key_entities_degree": top_entities(metrics, graph, "degree", 8),
        "key_entities_pagerank": top_entities(metrics, graph, "pagerank", 8),
        "metric_help": {
            "degree": "Count of direct network connections.",
            "betweenness": "How often the entity sits on shortest paths — useful for bridges.",
            "pagerank": "Relative connectedness. Not a criminality or risk score.",
        },
        "note": "Community labels are produced by greedy modularity on the undirected relationship graph.",
    }


@router.get("/path")
def path(
    source: str = Query(...),
    target: str = Query(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    graph = load_graph(db)
    payload = shortest_path_payload(graph, source, target)
    write_audit(db, user, "shortest_path", f"{source}->{target}")
    payload["evidence"] = _evidence_for_path(db, payload) if payload.get("found") else []
    return payload


@router.get("/expand/{entity_id}")
def expand(entity_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    graph = load_graph(db)
    if entity_id not in graph:
        raise HTTPException(404, "Entity not in graph")
    return neighborhood(graph, entity_id, hops=1)
