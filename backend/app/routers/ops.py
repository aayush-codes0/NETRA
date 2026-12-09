from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user, require_roles
from app.classroom_seed import seed_classroom_datasets
from app.config import settings
from app.database import get_db
from app.models import AuditLog, User

router = APIRouter(prefix="/api", tags=["ops"])


@router.get("/audit")
def audit_logs(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("supervisor", "admin")),
):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(200).all()
    return {
        "visible_to": user.role,
        "note": "Synthetic demo audit trail of investigator actions.",
        "items": [
            {
                "id": row.id,
                "username": row.username,
                "action": row.action,
                "detail": row.detail,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
    }


@router.get("/settings")
def settings_view(user: User = Depends(get_current_user)):
    return {
        "dataset_label": "SYNTHETIC INVESTIGATION DATA",
        "ai_provider": "groq" if settings.groq_api_key else "fallback",
        "groq_model": settings.groq_model if settings.groq_api_key else None,
        "graph_engine": "NetworkX",
        "database": "SQLite",
        "user": {"username": user.username, "display_name": user.display_name, "role": user.role},
        "integrity": "SHA-256 over canonical evidence payload",
    }


@router.post("/ops/load-sample-dataset")
def load_sample_dataset(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    res = seed_classroom_datasets(db)
    write_audit(db, user, "load_sample_dataset", f"created_cases={res['created_cases']}")
    return {"status": "ok", **res}
