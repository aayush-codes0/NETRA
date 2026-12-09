from __future__ import annotations

from datetime import datetime
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.graph_service import compute_metrics, load_graph, top_entities
from app.models import (
    AuditLog,
    Case,
    Document,
    Entity,
    Event,
    Evidence,
    ExtractedEntity,
    Relationship,
    User,
)

router = APIRouter(prefix="/api", tags=["workspace"])

ALLOWED_CASE_STATUSES = {"open", "in_review", "closed", "archived"}


class CaseCreate(BaseModel):
    case_code: Optional[str] = Field(default=None, max_length=40)
    title: str = Field(min_length=2, max_length=255)
    summary: str = Field(default="", max_length=4000)
    status: str = Field(default="open", max_length=40)


class CaseUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    summary: Optional[str] = Field(default=None, max_length=4000)
    status: Optional[str] = Field(default=None, max_length=40)


@router.get("/health")
def health():
    return {"status": "ok", "service": "netra"}


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    graph = load_graph(db)
    metrics = compute_metrics(graph)
    write_audit(db, user, "dashboard", "view")

    entity_dist_rows = (
        db.query(Entity.entity_type, func.count(Entity.id))
        .group_by(Entity.entity_type)
        .all()
    )
    case_status_rows = (
        db.query(Case.status, func.count(Case.id))
        .group_by(Case.status)
        .all()
    )

    total_docs = db.query(Document).count()
    processed_docs = db.query(Document).filter(Document.processing_status == "processed").count()
    pending_docs = db.query(Document).filter(Document.processing_status == "pending").count()
    error_docs = db.query(Document).filter(Document.processing_status == "error").count()
    avg_time_row = db.query(func.avg(Document.processing_time_ms)).filter(Document.processing_status == "processed").scalar()

    total_extracted = db.query(ExtractedEntity).count()
    reviewed_extracted = (
        db.query(ExtractedEntity)
        .filter(ExtractedEntity.review_status.in_(["approved", "rejected", "corrected"]))
        .count()
    )

    recent_logs = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(8)
        .all()
    )

    return {
        "dataset_label": "SYNTHETIC INVESTIGATION DATA",
        "cases": db.query(Case).count(),
        "entities": db.query(Entity).count(),
        "evidence": db.query(Evidence).count(),
        "relationships": graph.number_of_edges(),
        "documents": total_docs,
        "extracted_entities": total_extracted,
        "reviewed_entities": reviewed_extracted,
        "entity_distribution": [
            {"category": cat or "other", "count": count}
            for cat, count in sorted(entity_dist_rows, key=lambda x: x[1], reverse=True)
        ],
        "case_status_distribution": [
            {"status": status or "open", "count": count}
            for status, count in case_status_rows
        ],
        "document_stats": {
            "total": total_docs,
            "processed": processed_docs,
            "pending": pending_docs,
            "error": error_docs,
            "avg_processing_time_ms": round(float(avg_time_row or 0), 1),
        },
        "recent_activity": [
            {
                "id": log.id,
                "username": log.username,
                "action": log.action,
                "detail": log.detail,
                "created_at": log.created_at.isoformat(),
            }
            for log in recent_logs
        ],
        "key_entities": top_entities(metrics, graph, "betweenness", 5),
        "pipeline": [
            "Fragmented case records",
            "Entity and relationship graph",
            "Network analytics",
            "Evidence-backed copilot",
        ],
    }


@router.get("/cases")
def list_cases(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Case).order_by(Case.id.desc()).all()
    result = []
    for row in rows:
        entity_count = db.query(Entity).filter(Entity.case_id == row.id).count()
        document_count = db.query(Document).filter(Document.case_id == row.id).count()
        relationship_count = db.query(Relationship).filter(Relationship.case_id == row.id).count()
        result.append(
            {
                "id": row.id,
                "case_code": row.case_code,
                "title": row.title,
                "summary": row.summary,
                "status": row.status,
                "opened_at": row.opened_at.isoformat(),
                "dataset_label": row.dataset_label,
                "entity_count": entity_count,
                "document_count": document_count,
                "relationship_count": relationship_count,
            }
        )
    return result


@router.post("/cases", status_code=201)
def create_case(payload: CaseCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    status = payload.status.strip().lower()
    if status not in ALLOWED_CASE_STATUSES:
        raise HTTPException(400, f"Invalid status. Allowed: {', '.join(sorted(ALLOWED_CASE_STATUSES))}")

    code = (payload.case_code or "").strip().upper()
    if not code:
        code = f"CASE-{datetime.utcnow().strftime('%Y')}-{uuid.uuid4().hex[:4].upper()}"
    if db.query(Case).filter(Case.case_code == code).first():
        raise HTTPException(409, f"Case code '{code}' already exists.")

    row = Case(
        case_code=code,
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        status=status,
        opened_at=datetime.utcnow(),
        dataset_label="SYNTHETIC ACADEMIC DATASET",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    write_audit(db, user, "case_create", f"{row.case_code}: {row.title}")
    return {
        "id": row.id,
        "case_code": row.case_code,
        "title": row.title,
        "summary": row.summary,
        "status": row.status,
        "opened_at": row.opened_at.isoformat(),
        "dataset_label": row.dataset_label,
        "entity_count": 0,
        "document_count": 0,
        "relationship_count": 0,
    }


@router.put("/cases/{case_id}")
def update_case(case_id: int, payload: CaseUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.query(Case).filter(Case.id == case_id).first()
    if not row:
        raise HTTPException(404, "Case not found")

    if payload.title is not None:
        row.title = payload.title.strip()
    if payload.summary is not None:
        row.summary = payload.summary.strip()
    if payload.status is not None:
        status = payload.status.strip().lower()
        if status not in ALLOWED_CASE_STATUSES:
            raise HTTPException(400, f"Invalid status. Allowed: {', '.join(sorted(ALLOWED_CASE_STATUSES))}")
        row.status = status

    db.commit()
    db.refresh(row)
    write_audit(db, user, "case_update", f"{row.case_code} ({row.status})")
    return {
        "id": row.id,
        "case_code": row.case_code,
        "title": row.title,
        "summary": row.summary,
        "status": row.status,
        "opened_at": row.opened_at.isoformat(),
        "dataset_label": row.dataset_label,
    }


@router.delete("/cases/{case_id}")
def delete_case(
    case_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("supervisor", "admin")),
):
    row = db.query(Case).filter(Case.id == case_id).first()
    if not row:
        raise HTTPException(404, "Case not found")
    code = row.case_code

    # Clean up case-scoped records to prevent orphaned/mixed records
    db.query(ExtractedEntity).filter(ExtractedEntity.case_id == case_id).delete()
    db.query(Document).filter(Document.case_id == case_id).delete()
    db.query(Evidence).filter(Evidence.case_id == case_id).delete()
    db.query(Event).filter(Event.case_id == case_id).delete()
    db.query(Relationship).filter(Relationship.case_id == case_id).delete()

    case_entity_ids = [e.id for e in db.query(Entity).filter(Entity.case_id == case_id).all()]
    if case_entity_ids:
        db.query(Relationship).filter(
            (Relationship.source_id.in_(case_entity_ids)) | (Relationship.target_id.in_(case_entity_ids))
        ).delete(synchronize_session=False)
    db.query(Entity).filter(Entity.case_id == case_id).delete()
    db.delete(row)
    db.commit()

    write_audit(db, user, "case_delete", code)
    return {"deleted": True, "case_code": code}


@router.get("/cases/{case_id}")
def case_detail(case_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.query(Case).filter(Case.id == case_id).first()
    if not row:
        raise HTTPException(404, "Case not found")
    entities = db.query(Entity).filter(Entity.case_id == case_id).all()
    events = db.query(Event).filter(Event.case_id == case_id).order_by(Event.occurred_on).all()
    rels = db.query(Relationship).filter(Relationship.case_id == case_id).all()
    evidence = db.query(Evidence).filter(Evidence.case_id == case_id).all()
    documents = db.query(Document).filter(Document.case_id == case_id).order_by(Document.created_at.desc()).all()
    return {
        "id": row.id,
        "case_code": row.case_code,
        "title": row.title,
        "summary": row.summary,
        "status": row.status,
        "opened_at": row.opened_at.isoformat(),
        "dataset_label": row.dataset_label,
        "entities": [{"id": e.id, "name": e.name, "entity_type": e.entity_type, "location_label": e.location_label} for e in entities],
        "events": [
            {
                "id": ev.id,
                "title": ev.title,
                "description": ev.description,
                "occurred_on": ev.occurred_on,
                "location_label": ev.location_label,
            }
            for ev in events
        ],
        "relationships": [
            {"id": rel.id, "source_id": rel.source_id, "target_id": rel.target_id, "rel_type": rel.rel_type}
            for rel in rels
        ],
        "evidence": [{"id": ev.id, "title": ev.title, "source_ref": ev.source_ref} for ev in evidence],
        "documents": [
            {
                "id": d.id,
                "filename": d.filename,
                "file_type": d.file_type,
                "processing_status": d.processing_status,
                "created_at": d.created_at.isoformat(),
            }
            for d in documents
        ],
    }


@router.get("/entities")
def list_entities(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    q: str | None = None,
    entity_type: str | None = None,
    case_id: int | None = None,
):
    query = db.query(Entity)
    if q:
        query = query.filter(Entity.name.ilike(f"%{q}%"))
    if entity_type:
        query = query.filter(Entity.entity_type == entity_type)
    if case_id is not None:
        query = query.filter(Entity.case_id == case_id)
    rows = query.order_by(Entity.name).all()
    return [
        {
            "id": row.id,
            "name": row.name,
            "entity_type": row.entity_type,
            "community": row.community,
            "summary": row.summary,
            "location_label": row.location_label,
            "case_id": row.case_id,
        }
        for row in rows
    ]


@router.get("/entities/{entity_id}")
def entity_detail(entity_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    entity = db.query(Entity).filter(Entity.id == entity_id).first()
    if not entity:
        raise HTTPException(404, "Entity not found")
    graph = load_graph(db)
    metrics = compute_metrics(graph)
    rels = (
        db.query(Relationship)
        .filter((Relationship.source_id == entity_id) | (Relationship.target_id == entity_id))
        .all()
    )
    evidence = db.query(Evidence).filter(Evidence.entity_ids_csv.contains(entity_id)).all()
    neighbor_ids = set()
    for rel in rels:
        neighbor_ids.add(rel.source_id)
        neighbor_ids.add(rel.target_id)
    neighbor_ids.discard(entity_id)
    neighbors = db.query(Entity).filter(Entity.id.in_(neighbor_ids)).all() if neighbor_ids else []

    # Collect all cases this entity (or same-named entity records) is involved in
    same_name_entities = db.query(Entity).filter(Entity.name.ilike(entity.name)).all()
    same_name_ids = {item.id for item in same_name_entities} | {entity_id}
    case_ids = {item.case_id for item in same_name_entities if item.case_id is not None}
    for rel in rels:
        if rel.case_id is not None:
            case_ids.add(rel.case_id)
    for ev in evidence:
        if ev.case_id is not None:
            case_ids.add(ev.case_id)
    all_events = db.query(Event).all()
    matched_events = []
    for evt in all_events:
        evt_ids = {x.strip() for x in evt.entity_ids_csv.split(",") if x.strip()}
        if evt_ids & same_name_ids:
            matched_events.append(evt)
            if evt.case_id is not None:
                case_ids.add(evt.case_id)
    cases = db.query(Case).filter(Case.id.in_(case_ids)).order_by(Case.id.desc()).all() if case_ids else []

    write_audit(db, user, "entity_view", entity_id)
    return {
        "entity": {
            "id": entity.id,
            "name": entity.name,
            "entity_type": entity.entity_type,
            "community": entity.community,
            "summary": entity.summary,
            "location_label": entity.location_label,
            "case_id": entity.case_id,
        },
        "metrics": metrics.get(entity_id, {}),
        "cases": [
            {
                "id": c.id,
                "case_code": c.case_code,
                "title": c.title,
                "status": c.status,
                "opened_at": c.opened_at.isoformat(),
            }
            for c in cases
        ],
        "events": [
            {
                "id": evt.id,
                "title": evt.title,
                "description": evt.description,
                "occurred_on": evt.occurred_on,
                "location_label": evt.location_label,
                "case_id": evt.case_id,
            }
            for evt in matched_events
        ],
        "relationships": [
            {
                "id": rel.id,
                "source_id": rel.source_id,
                "target_id": rel.target_id,
                "rel_type": rel.rel_type,
                "description": rel.description,
                "occurred_on": rel.occurred_on,
            }
            for rel in rels
        ],
        "neighbors": [{"id": n.id, "name": n.name, "entity_type": n.entity_type} for n in neighbors],
        "evidence": [
            {"id": ev.id, "title": ev.title, "source_ref": ev.source_ref, "relationship_id": ev.relationship_id}
            for ev in evidence
        ],
    }


@router.get("/explore")
def explore_cross_case(
    q: str | None = None,
    entity_id: str | None = None,
    entity_type: str | None = None,
    date: str | None = None,
    since: str | None = None,
    until: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Explore cases, relationships, events, and evidence by person/entity or date."""
    case_map = {c.id: c for c in db.query(Case).all()}
    entity_map = {e.id: e for e in db.query(Entity).all()}

    target_entities: list[Entity] = []
    if entity_id and entity_id in entity_map:
        base = entity_map[entity_id]
        target_entities = [e for e in entity_map.values() if e.name.lower() == base.name.lower()]
    elif q or entity_type:
        for e in entity_map.values():
            if entity_type and e.entity_type != entity_type:
                continue
            if q and q.lower() not in e.name.lower() and q.lower() not in e.summary.lower():
                continue
            target_entities.append(e)

    target_ids = {e.id for e in target_entities}
    has_entity_filter = bool(entity_id or q or entity_type)
    has_date_filter = bool(date or since or until)

    def _date_match(d_str: str | None) -> bool:
        if not has_date_filter:
            return True
        if not d_str:
            return False
        val = d_str[:10]
        if date and val != date:
            return False
        if since and val < since:
            return False
        if until and val > until:
            return False
        return True

    matched_rels = []
    for rel in db.query(Relationship).all():
        if has_entity_filter and not ({rel.source_id, rel.target_id} & target_ids):
            continue
        if not _date_match(rel.occurred_on):
            continue
        c = case_map.get(rel.case_id) if rel.case_id else None
        matched_rels.append(
            {
                "id": rel.id,
                "source_id": rel.source_id,
                "source_name": entity_map[rel.source_id].name if rel.source_id in entity_map else rel.source_id,
                "target_id": rel.target_id,
                "target_name": entity_map[rel.target_id].name if rel.target_id in entity_map else rel.target_id,
                "rel_type": rel.rel_type,
                "description": rel.description,
                "occurred_on": rel.occurred_on,
                "case_id": rel.case_id,
                "case_code": c.case_code if c else None,
            }
        )

    matched_events = []
    for evt in db.query(Event).all():
        evt_ids = {x.strip() for x in evt.entity_ids_csv.split(",") if x.strip()}
        if has_entity_filter and not (evt_ids & target_ids):
            continue
        if not _date_match(evt.occurred_on):
            continue
        c = case_map.get(evt.case_id) if evt.case_id else None
        matched_events.append(
            {
                "id": evt.id,
                "title": evt.title,
                "description": evt.description,
                "occurred_on": evt.occurred_on,
                "location_label": evt.location_label,
                "case_id": evt.case_id,
                "case_code": c.case_code if c else None,
            }
        )

    matched_evidence = []
    for ev in db.query(Evidence).all():
        ev_ids = {x.strip() for x in ev.entity_ids_csv.split(",") if x.strip()}
        if has_entity_filter and not (ev_ids & target_ids):
            continue
        if not _date_match(ev.recorded_at):
            continue
        c = case_map.get(ev.case_id) if ev.case_id else None
        matched_evidence.append(
            {
                "id": ev.id,
                "title": ev.title,
                "source_ref": ev.source_ref,
                "recorded_at": ev.recorded_at,
                "case_id": ev.case_id,
                "case_code": c.case_code if c else None,
            }
        )

    case_ids = set()
    if has_entity_filter and not has_date_filter:
        for e in target_entities:
            if e.case_id is not None:
                case_ids.add(e.case_id)
    for item in matched_rels:
        if item["case_id"] is not None:
            case_ids.add(item["case_id"])
    for item in matched_events:
        if item["case_id"] is not None:
            case_ids.add(item["case_id"])
    for item in matched_evidence:
        if item["case_id"] is not None:
            case_ids.add(item["case_id"])
    if has_date_filter and not has_entity_filter:
        for cid, c in case_map.items():
            if _date_match(c.opened_at.isoformat()):
                case_ids.add(cid)

    matched_cases = [
        {
            "id": case_map[cid].id,
            "case_code": case_map[cid].case_code,
            "title": case_map[cid].title,
            "status": case_map[cid].status,
            "opened_at": case_map[cid].opened_at.isoformat(),
        }
        for cid in sorted(case_ids, reverse=True)
        if cid in case_map
    ]

    return {
        "cases": matched_cases,
        "entities": [
            {
                "id": e.id,
                "name": e.name,
                "entity_type": e.entity_type,
                "case_id": e.case_id,
                "case_code": case_map[e.case_id].case_code if e.case_id in case_map else None,
            }
            for e in target_entities
        ],
        "relationships": matched_rels,
        "events": matched_events,
        "evidence": matched_evidence,
    }
