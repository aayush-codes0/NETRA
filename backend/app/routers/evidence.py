from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user
from app.database import get_db
from app.integrity import verify_evidence
from app.models import Evidence, User

router = APIRouter(prefix="/api/evidence", tags=["evidence"])


@router.get("")
def list_evidence(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Evidence).order_by(Evidence.recorded_at).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "source_ref": row.source_ref,
            "recorded_at": row.recorded_at,
            "case_id": row.case_id,
            "relationship_id": row.relationship_id,
            "entity_ids_csv": row.entity_ids_csv,
            "is_integrity_drill": bool(row.is_integrity_drill),
        }
        for row in rows
    ]


@router.get("/{evidence_id}")
def evidence_detail(evidence_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not row:
        raise HTTPException(404, "Evidence not found")
    return {
        "id": row.id,
        "title": row.title,
        "body": row.body,
        "source_ref": row.source_ref,
        "recorded_at": row.recorded_at,
        "case_id": row.case_id,
        "relationship_id": row.relationship_id,
        "entity_ids": [item for item in row.entity_ids_csv.split(",") if item],
        "integrity_hash": row.integrity_hash,
        "is_integrity_drill": bool(row.is_integrity_drill),
        "dataset_label": "SYNTHETIC INVESTIGATION DATA",
    }


@router.post("/{evidence_id}/verify")
def verify(evidence_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not row:
        raise HTTPException(404, "Evidence not found")
    result = verify_evidence(row)
    write_audit(db, user, "evidence_verify", f"{evidence_id}:{result['status_label']}")
    return result
