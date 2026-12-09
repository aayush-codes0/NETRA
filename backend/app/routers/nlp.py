from __future__ import annotations

import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user
from app.database import get_db
from app.models import Case, Document, Entity, ExtractedEntity, Relationship, User
from app.nlp_service import _infer_rel_type, evaluate_nlp_pipeline, extract_entities

router = APIRouter(prefix="/api/nlp", tags=["nlp"])

VALID_CATEGORIES = {"person", "organization", "location", "date", "equipment", "identifier", "event", "transaction"}
VALID_REVIEW_STATUSES = {"pending", "approved", "rejected", "corrected"}


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=5, max_length=50000)
    case_id: Optional[int] = None
    save_to_review: bool = False


class ReviewUpdate(BaseModel):
    review_status: str
    corrected_text: Optional[str] = None
    corrected_category: Optional[str] = None


class SaveExtractionsRequest(BaseModel):
    case_id: int
    extraction_ids: Optional[list[str]] = None


@router.post("/analyze")
def analyze_text(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = extract_entities(payload.text)
    queued_count = 0

    if payload.save_to_review:
        if payload.case_id is None:
            raise HTTPException(400, "case_id is required when saving to extraction review")
        case = db.query(Case).filter(Case.id == payload.case_id).first()
        if not case:
            raise HTTPException(404, "Selected case not found")

        doc = Document(
            id=f"doc-{uuid.uuid4().hex[:8]}",
            case_id=payload.case_id,
            filename="nlp_workspace_snippet.txt",
            file_type="text",
            file_size=len(payload.text.encode("utf-8")),
            upload_status="uploaded",
            processing_status="processed",
            raw_text=payload.text.strip(),
            processing_time_ms=result["processing_time_ms"],
            uploaded_by=user.username,
        )
        db.add(doc)
        db.flush()

        for ent in result["entities"]:
            db.add(
                ExtractedEntity(
                    id=f"ext-{uuid.uuid4().hex[:8]}",
                    document_id=doc.id,
                    case_id=payload.case_id,
                    text=ent["text"][:255],
                    normalized_text=ent["normalized_text"][:255],
                    category=ent["category"],
                    source_snippet=ent["source_snippet"][:1000],
                    extraction_method=ent["extraction_method"],
                    review_status="pending",
                )
            )
            queued_count += 1
        db.commit()
        write_audit(db, user, "nlp_analyze_queue", f"{case.case_code}: {queued_count} entities queued")
    else:
        write_audit(db, user, "nlp_analyze", f"{len(result['entities'])} entities detected")

    return {**result, "queued_count": queued_count}


@router.get("/extractions")
def list_extractions(
    case_id: Optional[int] = None,
    review_status: Optional[str] = None,
    category: Optional[str] = None,
    document_id: Optional[str] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(ExtractedEntity)
    if case_id is not None:
        query = query.filter(ExtractedEntity.case_id == case_id)
    if review_status:
        query = query.filter(ExtractedEntity.review_status == review_status)
    if category:
        query = query.filter(ExtractedEntity.category == category)
    if document_id:
        query = query.filter(ExtractedEntity.document_id == document_id)

    rows = query.order_by(ExtractedEntity.created_at.desc()).all()
    case_map = {c.id: c.case_code for c in db.query(Case).all()}
    doc_map = {d.id: d.filename for d in db.query(Document).all()}

    return [
        {
            "id": r.id,
            "document_id": r.document_id,
            "document_name": doc_map.get(r.document_id or "", "Direct Input"),
            "case_id": r.case_id,
            "case_code": case_map.get(r.case_id, ""),
            "text": r.text,
            "normalized_text": r.normalized_text,
            "category": r.category,
            "source_snippet": r.source_snippet,
            "extraction_method": r.extraction_method,
            "review_status": r.review_status,
            "corrected_text": r.corrected_text,
            "corrected_category": r.corrected_category,
            "saved_entity_id": r.saved_entity_id,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.patch("/extractions/{ext_id}")
def update_extraction(
    ext_id: str,
    payload: ReviewUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    row = db.query(ExtractedEntity).filter(ExtractedEntity.id == ext_id).first()
    if not row:
        raise HTTPException(404, "Extraction record not found")

    status = payload.review_status.strip().lower()
    if status not in VALID_REVIEW_STATUSES:
        raise HTTPException(400, f"Invalid review_status. Allowed: {', '.join(sorted(VALID_REVIEW_STATUSES))}")

    row.review_status = status
    if payload.corrected_text is not None and payload.corrected_text.strip():
        row.corrected_text = payload.corrected_text.strip()[:255]
    if payload.corrected_category is not None and payload.corrected_category.strip():
        cat = payload.corrected_category.strip().lower()
        if cat not in VALID_CATEGORIES:
            raise HTTPException(400, f"Invalid category. Allowed: {', '.join(sorted(VALID_CATEGORIES))}")
        row.corrected_category = cat

    db.commit()
    db.refresh(row)
    write_audit(db, user, "extraction_review", f"{ext_id} -> {status}")
    return {
        "id": row.id,
        "review_status": row.review_status,
        "corrected_text": row.corrected_text,
        "corrected_category": row.corrected_category,
    }


@router.post("/extractions/save")
def save_approved_extractions(
    payload: SaveExtractionsRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    case = db.query(Case).filter(Case.id == payload.case_id).first()
    if not case:
        raise HTTPException(404, "Case not found")

    query = db.query(ExtractedEntity).filter(
        ExtractedEntity.case_id == payload.case_id,
        ExtractedEntity.review_status.in_(["approved", "corrected"]),
        ExtractedEntity.saved_entity_id.is_(None),
    )
    if payload.extraction_ids:
        query = query.filter(ExtractedEntity.id.in_(payload.extraction_ids))

    rows = query.all()
    if not rows:
        return {"saved_entities": 0, "saved_relationships": 0, "message": "No new approved extractions to save."}

    existing_entities = db.query(Entity).filter(Entity.case_id == payload.case_id).all()
    by_name = {e.name.lower(): e for e in existing_entities}

    saved_entities_count = 0
    doc_entity_groups: dict[str, list[Entity]] = {}

    for row in rows:
        final_name = (row.corrected_text or row.normalized_text or row.text).strip()
        final_cat = (row.corrected_category or row.category).strip().lower()
        # Map 'date' to 'event' for graph node taxonomy if needed, or keep category cleanly
        graph_cat = final_cat if final_cat in VALID_CATEGORIES else "identifier"

        existing = by_name.get(final_name.lower())
        if existing:
            row.saved_entity_id = existing.id
            ent_obj = existing
        else:
            ent_id = f"ent-{uuid.uuid4().hex[:8]}"
            ent_obj = Entity(
                id=ent_id,
                name=final_name,
                entity_type=graph_cat,
                community=case.case_code.lower(),
                summary=f"Extracted via {row.extraction_method} from case {case.case_code}.",
                location_label="",
                case_id=case.id,
                attributes_json=json.dumps({
                    "dataset": "SYNTHETIC ACADEMIC DATASET",
                    "extraction_method": row.extraction_method,
                    "source_snippet": row.source_snippet[:240],
                }),
            )
            db.add(ent_obj)
            by_name[final_name.lower()] = ent_obj
            row.saved_entity_id = ent_id
            saved_entities_count += 1

        group_key = row.document_id or f"case-{case.id}"
        doc_entity_groups.setdefault(group_key, []).append(ent_obj)

    db.flush()

    # Link co-occurring entities from the same document into graph relationships
    saved_rels_count = 0
    existing_rels = {
        (r.source_id, r.target_id)
        for r in db.query(Relationship).filter(Relationship.case_id == case.id).all()
    }
    for group_ents in doc_entity_groups.values():
        unique_ents = []
        seen_ids = set()
        for e in group_ents:
            if e.id not in seen_ids:
                seen_ids.add(e.id)
                unique_ents.append(e)
        if len(unique_ents) < 2:
            continue
        anchor = unique_ents[0]
        for other in unique_ents[1:]:
            if (anchor.id, other.id) in existing_rels or (other.id, anchor.id) in existing_rels:
                continue
            rel_type = _infer_rel_type(other.summary or "")
            db.add(
                Relationship(
                    id=f"rel-{uuid.uuid4().hex[:8]}",
                    source_id=anchor.id,
                    target_id=other.id,
                    rel_type=rel_type,
                    description=f"Inferred from approved document extraction in {case.case_code}.",
                    occurred_on="",
                    case_id=case.id,
                    weight=1,
                )
            )
            existing_rels.add((anchor.id, other.id))
            saved_rels_count += 1

    db.commit()
    write_audit(db, user, "extraction_save", f"{case.case_code}: +{saved_entities_count} entities, +{saved_rels_count} links")
    return {
        "saved_entities": saved_entities_count,
        "saved_relationships": saved_rels_count,
        "message": f"Saved {saved_entities_count} new entities and {saved_rels_count} relationships to {case.case_code}.",
    }


@router.get("/evaluate")
def evaluate_pipeline(user: User = Depends(get_current_user)):
    return evaluate_nlp_pipeline()
