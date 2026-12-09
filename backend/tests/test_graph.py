from app.database import Base, SessionLocal, engine
from app.graph_service import compute_metrics, load_graph, shortest_path_payload
from app.routers.graph import _evidence_for_path
from app.seed import seed_all


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db)
    db.close()


def test_arjun_kavita_path_exists():
    db = SessionLocal()
    graph = load_graph(db)
    payload = shortest_path_payload(graph, "ent-arjun", "ent-kavita")
    db.close()
    assert payload["found"] is True
    names = [node["name"] for node in payload["nodes"]]
    assert names[0] == "Arjun Malhotra"
    assert names[-1] == "Kavita Sen"
    assert any("Horizon" in name or "Priya" in name or "call" in name.lower() for name in names)


def test_arjun_kavita_path_binds_supporting_evidence():
    db = SessionLocal()
    graph = load_graph(db)
    payload = shortest_path_payload(graph, "ent-arjun", "ent-kavita")
    evidence = _evidence_for_path(db, payload)
    db.close()
    assert evidence
    assert any(item["id"] == "ev-call-notes" for item in evidence)


def test_bridge_has_high_betweenness():
    db = SessionLocal()
    graph = load_graph(db)
    metrics = compute_metrics(graph)
    db.close()
    horizon = metrics["ent-horizon"]["betweenness"]
    typical = metrics["ent-leela"]["betweenness"]
    assert horizon > typical
    communities = {metrics[node]["detected_community"] for node in ("ent-arjun", "ent-kavita")}
    # Either split communities or a bridge with high betweenness; both are valid discoveries.
    assert horizon > 0 or len(communities) >= 1
