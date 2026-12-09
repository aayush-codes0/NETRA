from app.ai.copilot import ground_and_ask
from app.database import Base, SessionLocal, engine
from app.seed import seed_all


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db)
    db.close()


def test_path_question_is_grounded():
    db = SessionLocal()
    result = ground_and_ask(db, "How is Arjun Malhotra connected to Kavita Sen?")
    db.close()
    assert result["facts_found"] is True
    assert result["path"]["nodes"]
    assert all(item["id"].startswith("ev-") for item in result["evidence"])


def test_unknown_entities_do_not_invent_evidence():
    db = SessionLocal()
    result = ground_and_ask(db, "How is Entity A connected to Entity Z?")
    db.close()
    assert result["facts_found"] is False
    assert result["evidence"] == []
    assert "could not" in result["answer"].lower() or "could not" in (result.get("reason") or "").lower()
