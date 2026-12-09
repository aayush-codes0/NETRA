"""Re-seed SYNTHETIC INVESTIGATION DATA. Run from backend/: python -m app.reseed"""

from app.database import Base, SessionLocal, engine
from app.seed import seed_all

if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_all(db)
        print("Seeded SYNTHETIC INVESTIGATION DATA.")
    finally:
        db.close()
