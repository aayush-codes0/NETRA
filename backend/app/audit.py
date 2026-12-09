from sqlalchemy.orm import Session

from app.models import AuditLog, User


def write_audit(db: Session, user: User | None, action: str, detail: str = "") -> None:
    db.add(
        AuditLog(
            username=user.username if user else "anonymous",
            action=action,
            detail=detail[:2000],
        )
    )
    db.commit()
