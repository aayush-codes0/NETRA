from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routers import auth, copilot, documents, evidence, graph, nlp, ops, reports, workspace
from app.seed import seed_if_empty

app = FastAPI(title="NETRA", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(workspace.router)
app.include_router(graph.router)
app.include_router(evidence.router)
app.include_router(copilot.router)
app.include_router(ops.router)
app.include_router(documents.router)
app.include_router(nlp.router)
app.include_router(reports.router)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_if_empty(db)
    finally:
        db.close()
