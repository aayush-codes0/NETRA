from app.database import Base, SessionLocal, engine
from app.integrity import compute_hash, verify_evidence
from app.models import Evidence
from app.seed import seed_all


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db)
    db.close()


def test_normal_evidence_verifies():
    db = SessionLocal()
    row = db.query(Evidence).filter(Evidence.id == "ev-call-notes").first()
    result = verify_evidence(row)
    db.close()
    assert result["verified"] is True


def test_integrity_drill_mismatches():
    db = SessionLocal()
    row = db.query(Evidence).filter(Evidence.id == "ev-integrity-drill").first()
    result = verify_evidence(row)
    assert result["verified"] is False
    assert row.is_integrity_drill == 1
    row.integrity_hash = compute_hash(row)
    assert verify_evidence(row)["verified"] is True
    db.close()
