from __future__ import annotations

from difflib import SequenceMatcher
import re

from sqlalchemy.orm import Session

from app.ai.factory import get_provider
from app.graph_service import load_graph, neighborhood, shortest_path_payload
from app.models import Case, Entity, Evidence, Relationship

SYSTEM = """You are NETRA Investigation Copilot, a decision-support assistant for investigators.
Use ONLY the JSON facts provided. Do not invent entities, paths, evidence IDs, or accusations.
Use neutral language: relationship detected, associated entity, evidence record, analytical indicator.
If facts.found is false or evidence is empty, say the system could not find supporting evidence.
Keep the answer to 2-4 sentences. Do not add a sources list; the UI will render evidence IDs from facts."""


def resolve_entity(db: Session, token: str) -> Entity | None:
    token = re.sub(r"[?.!,]+$", "", token.strip())
    if not token:
        return None
    exact = db.query(Entity).filter(Entity.id == token).first()
    if exact:
        return exact
    exact_name = db.query(Entity).filter(Entity.name.ilike(token)).first()
    if exact_name:
        return exact_name
    partial = db.query(Entity).filter(Entity.name.ilike(f"%{token}%")).all()
    if partial:
        partial.sort(key=lambda e: len(e.name))
        return partial[0]
    token_low = token.lower()
    best_score = 0.0
    best_entity = None
    for ent in db.query(Entity).all():
        score = SequenceMatcher(None, token_low, ent.name.lower()).ratio()
        if score > best_score:
            best_score = score
            best_entity = ent
    return best_entity if best_score >= 0.6 else None


def find_entities_in_question(question: str, db: Session) -> list[Entity]:
    q_low = question.lower()
    all_entities = db.query(Entity).all()
    matched: list[tuple[int, Entity]] = []
    seen_ids: set[str] = set()

    # 1. Full name matches (longest names first to avoid partial shadowing)
    matched_names: set[str] = set()
    for ent in sorted(all_entities, key=lambda e: len(e.name), reverse=True):
        name_low = ent.name.lower()
        idx = q_low.find(name_low)
        if idx != -1 and ent.id not in seen_ids and name_low not in matched_names:
            seen_ids.add(ent.id)
            matched_names.add(name_low)
            matched.append((idx, ent))

    # 2. Multi-word or distinctive token matches (>= 4 chars, not generic stopwords)
    stopwords = {"what", "when", "where", "which", "about", "there", "their", "these", "those", "with", "from", "into", "around", "between", "connected", "connect", "connects", "relationship", "evidence", "case", "show", "tell", "find", "summary", "summarize", "strongest", "services", "private", "limited", "corp"}
    q_words = [w for w in re.findall(r"[a-z0-9-]+", q_low) if len(w) >= 4 and w not in stopwords]
    if q_words:
        for ent in all_entities:
            if ent.id in seen_ids:
                continue
            ent_words = [w for w in re.findall(r"[a-z0-9-]+", ent.name.lower()) if len(w) >= 4 and w not in stopwords]
            overlap = [w for w in ent_words if w in q_words]
            if overlap and (len(overlap) >= 2 or len(overlap[0]) >= 5):
                idx = q_low.find(overlap[0])
                seen_ids.add(ent.id)
                matched.append((idx, ent))

    matched.sort(key=lambda item: item[0])
    return [ent for _, ent in matched]


def extract_entity_pair(question: str, db: Session) -> tuple[Entity | None, Entity | None]:
    patterns = [
        r"how is (.+?) connected to (.+?)[?.]?$",
        r"how are (.+?) and (.+?) connected",
        r"what connects (.+?) to (.+?)[?.]?$",
        r"path between (.+?) and (.+?)[?.]?$",
        r"link between (.+?) and (.+?)[?.]?$",
    ]
    for pat in patterns:
        match = re.search(pat, question.strip(), re.I)
        if match:
            left = resolve_entity(db, match.group(1))
            right = resolve_entity(db, match.group(2))
            if left and right:
                return left, right
    hits = find_entities_in_question(question, db)
    if len(hits) >= 2:
        return hits[0], hits[1]
    if len(hits) == 1:
        return hits[0], None
    return None, None


def _evidence_for_entity(db: Session, entity_id: str) -> list[dict]:
    rows = db.query(Evidence).all()
    out = []
    for item in rows:
        ids = set(item.entity_ids_csv.split(",")) if item.entity_ids_csv else set()
        if entity_id in ids:
            out.append(
                {
                    "id": item.id,
                    "title": item.title,
                    "source_ref": item.source_ref,
                    "relationship_id": item.relationship_id,
                    "recorded_at": item.recorded_at,
                }
            )
    return out


def _find_case_in_question(question: str, db: Session) -> Case | None:
    q_low = question.lower()
    cases = db.query(Case).all()
    for c in cases:
        if c.case_code.lower() in q_low:
            return c
    stopwords = {"case", "about", "what", "which", "missing", "audit", "report", "with", "from", "this", "that"}
    q_words = {w for w in re.findall(r"[a-z0-9]+", q_low) if len(w) >= 4 and w not in stopwords}
    best_case = None
    best_hits = 0
    for c in cases:
        title_words = {w for w in re.findall(r"[a-z0-9]+", c.title.lower()) if len(w) >= 4 and w not in stopwords}
        hits = len(q_words & title_words)
        if hits > best_hits:
            best_hits = hits
            best_case = c
    return best_case if best_hits >= 2 else None


def evidence_for_edges(db: Session, edge_ids: list[str]) -> list[dict]:
    if not edge_ids:
        return []
    rows = db.query(Evidence).filter(Evidence.relationship_id.in_(edge_ids)).all()
    extra_ids = set()
    for edge_id in edge_ids:
        rel = db.query(Relationship).filter(Relationship.id == edge_id).first()
        if rel:
            extra_ids.add(rel.source_id)
            extra_ids.add(rel.target_id)
    more = []
    if extra_ids:
        all_ev = db.query(Evidence).all()
        for item in all_ev:
            ids = set(item.entity_ids_csv.split(",")) if item.entity_ids_csv else set()
            if ids & extra_ids:
                more.append(item)
    seen = set()
    out = []
    for item in list(rows) + more:
        if item.id in seen:
            continue
        seen.add(item.id)
        out.append(
            {
                "id": item.id,
                "title": item.title,
                "source_ref": item.source_ref,
                "relationship_id": item.relationship_id,
                "recorded_at": item.recorded_at,
            }
        )
    return out


def ground_and_ask(db: Session, question: str) -> dict:
    graph = load_graph(db)
    provider = get_provider()
    q = question.lower()

    if "strongest" in q or "around" in q or "neighborhood" in q:
        source, _ = extract_entity_pair(question, db)
        if source is None:
            source = resolve_entity(db, "Arjun Malhotra") if "arjun" in q else None
            tokens = re.findall(r"[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+", question)
            if source is None and tokens:
                source = resolve_entity(db, tokens[0])
        if source is None:
            facts = {"intent": "neighborhood", "found": False, "reason": "Could not resolve an entity in the question."}
            return _finalize(provider, question, facts, [], [])
        neigh = neighborhood(graph, source.id, hops=1)
        facts = {"intent": "neighborhood", "found": True, "focus": {"id": source.id, "name": source.name}, **neigh}
        return _finalize(provider, question, facts, neigh.get("nodes", []), [])

    if "summarize" in q and "evidence" in q:
        rows = db.query(Evidence).limit(12).all()
        evidence = [
            {"id": row.id, "title": row.title, "source_ref": row.source_ref, "relationship_id": row.relationship_id}
            for row in rows
        ]
        facts = {"intent": "summarize_evidence", "found": bool(evidence), "evidence": evidence}
        return _finalize(provider, question, facts, [], evidence)

    # Case-level query first if a case code or case title is explicitly referenced
    if "case" in q or re.search(r"\bcase-[a-z0-9-]+\b", q):
        case = _find_case_in_question(question, db)
        if case is not None:
            case_entities = db.query(Entity).filter(Entity.case_id == case.id).all()
            case_evidence = db.query(Evidence).filter(Evidence.case_id == case.id).all()
            nodes = [{"id": e.id, "name": e.name, "entity_type": e.entity_type} for e in case_entities]
            evidence = [
                {"id": ev.id, "title": ev.title, "source_ref": ev.source_ref, "relationship_id": ev.relationship_id}
                for ev in case_evidence
            ]
            facts = {
                "intent": "case_summary",
                "found": True,
                "case": {"case_code": case.case_code, "title": case.title, "status": case.status, "summary": case.summary},
                "entity_count": len(nodes),
                "entities": nodes[:10],
            }
            return _finalize(provider, question, facts, nodes, evidence)

    left, right = extract_entity_pair(question, db)

    # Path query between two matched entities
    if left is not None and right is not None:
        path = shortest_path_payload(graph, left.id, right.id)
        edge_ids = [edge["id"] for edge in path.get("edges", []) if edge.get("id")]
        evidence = evidence_for_edges(db, edge_ids) if path.get("found") else []
        facts = {
            "intent": "path",
            "from": {"id": left.id, "name": left.name},
            "to": {"id": right.id, "name": right.name},
            **path,
            "evidence_ids": [item["id"] for item in evidence],
        }
        return _finalize(provider, question, facts, path.get("nodes", []), evidence)

    # Single-entity query (returns neighborhood + entity summary + linked evidence)
    if left is not None and right is None:
        neigh = neighborhood(graph, left.id, hops=1)
        evidence = _evidence_for_entity(db, left.id)
        facts = {
            "intent": "neighborhood",
            "found": True,
            "focus": {"id": left.id, "name": left.name, "type": left.entity_type, "summary": left.summary},
            **neigh,
        }
        return _finalize(provider, question, facts, neigh.get("nodes", []), evidence)

    # Case-level query (e.g., "Tell me about CASE-LAB-2026" or "missing research equipment")
    case = _find_case_in_question(question, db)
    if case is not None:
        case_entities = db.query(Entity).filter(Entity.case_id == case.id).all()
        case_evidence = db.query(Evidence).filter(Evidence.case_id == case.id).all()
        nodes = [{"id": e.id, "name": e.name, "entity_type": e.entity_type} for e in case_entities]
        evidence = [
            {"id": ev.id, "title": ev.title, "source_ref": ev.source_ref, "relationship_id": ev.relationship_id}
            for ev in case_evidence
        ]
        facts = {
            "intent": "case_summary",
            "found": True,
            "case": {"case_code": case.case_code, "title": case.title, "status": case.status, "summary": case.summary},
            "entity_count": len(nodes),
            "entities": nodes[:10],
        }
        return _finalize(provider, question, facts, nodes, evidence)

    # Keyword search across evidence records
    keywords = [w for w in re.findall(r"[a-z0-9-]+", q) if len(w) >= 4 and w not in {"what", "when", "where", "which", "about", "there", "with", "from", "show", "tell", "find"}]
    if keywords:
        matched_ev = []
        for row in db.query(Evidence).all():
            hay = f"{row.title} {row.body} {row.source_ref}".lower()
            if any(k in hay for k in keywords):
                matched_ev.append(
                    {"id": row.id, "title": row.title, "source_ref": row.source_ref, "relationship_id": row.relationship_id}
                )
        if matched_ev:
            facts = {"intent": "evidence_search", "found": True, "evidence": matched_ev[:8]}
            return _finalize(provider, question, facts, [], matched_ev[:8])

    facts = {
        "intent": "path",
        "found": False,
        "reason": "Could not match any known entity, case, or evidence record in the question.",
    }
    return _finalize(provider, question, facts, [], [])


def _finalize(provider, question: str, facts: dict, nodes: list, evidence: list) -> dict:
    import json

    allowed_ids = {item["id"] for item in evidence}
    try:
        answer = provider.complete(SYSTEM, f"Question: {question}\nFacts JSON: {json.dumps(facts)}")
    except Exception:
        from app.ai.fallback import FallbackProvider

        provider = FallbackProvider()
        answer = provider.complete(SYSTEM, "")
        answer += " " + _deterministic_answer(facts)

    if provider.name == "fallback":
        answer = _deterministic_answer(facts)

    # Never keep model-invented evidence IDs.
    invented = set(re.findall(r"ev-[a-z0-9-]+", answer, re.I)) - allowed_ids
    if invented:
        answer = re.sub(r"\s*Evidence IDs?:.*", "", answer, flags=re.I)
        answer += " Supporting evidence is listed only in the evidence panel from retrieved records."

    confidence = "grounded" if facts.get("found") and (evidence or facts.get("intent") == "neighborhood") else "ungrounded"
    if not facts.get("found"):
        confidence = "no_supporting_path"

    return {
        "answer": answer,
        "confidence": confidence,
        "provider": provider.name,
        "path": {"nodes": nodes, "edges": facts.get("edges", [])},
        "evidence": evidence,
        "entities": nodes,
        "facts_found": bool(facts.get("found")),
        "reason": facts.get("reason"),
    }


def _deterministic_answer(facts: dict) -> str:
    if not facts.get("found"):
        return facts.get("reason") or "The system could not find supporting evidence in the current graph."
    if facts.get("intent") == "path":
        names = [node["name"] for node in facts.get("nodes", [])]
        if len(names) >= 2:
            hop = " -> ".join(names)
            return (
                f"A relationship path was detected between {facts['from']['name']} and {facts['to']['name']}: {hop}. "
                "This is an analytical association from recorded relationships, not a determination of wrongdoing. "
                "Open supporting evidence records for source details."
            )
    if facts.get("intent") == "neighborhood":
        focus = facts.get("focus", {})
        name = focus.get("name", "the entity")
        count = len(facts.get("nodes", []))
        summary = focus.get("summary")
        base = f"{name} is connected to {count} entities within one hop in the current graph."
        return f"{base} {summary}" if summary else base
    if facts.get("intent") == "case_summary":
        c = facts.get("case", {})
        return f"{c.get('case_code')} ({c.get('title')}) is currently {c.get('status')} with {facts.get('entity_count', 0)} entities. {c.get('summary', '')}".strip()
    if facts.get("intent") == "evidence_search":
        n = len(facts.get("evidence", []))
        return f"Found {n} matching evidence record(s) in the ledger."
    if facts.get("intent") == "summarize_evidence":
        n = len(facts.get("evidence", []))
        return f"{n} evidence records are currently loaded in the ledger."
    return "Retrieved graph facts are shown below."
