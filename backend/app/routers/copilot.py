from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.copilot import ground_and_ask
from app.audit import write_audit
from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.schemas import CopilotAsk

router = APIRouter(prefix="/api/copilot", tags=["copilot"])


@router.post("/ask")
def ask(body: CopilotAsk, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    result = ground_and_ask(db, body.question)
    write_audit(db, user, "copilot_ask", body.question[:300])
    return result
