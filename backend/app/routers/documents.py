from __future__ import annotations

import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.document_service import detect_file_type, extract_text_from_bytes
from app.models import Case, Document, ExtractedEntity, User
from app.nlp_service import extract_entities

router = APIRouter(prefix="/api/documents", tags=["documents"])

SAMPLES_DIR = Path(__file__).resolve().parents[2].parent / "sample_datasets"


class DirectTextCreate(BaseModel):
    case_id: int
    title: str = Field(min_length=2, max_length=255)
    raw_text: str = Field(min_length=10, max_length=100000)


@router.get("")
def list_documents(
    case_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Document)
    if case_id is not None:
        query = query.filter(Document.case_id == case_id)
    docs = query.order_by(Document.created_at.desc()).all()

    case_map = {c.id: c for c in db.query(Case).all()}
    result = []
    for doc in docs:
        ext_count = db.query(ExtractedEntity).filter(ExtractedEntity.document_id == doc.id).count()
        c = case_map.get(doc.case_id)
        result.append(
            {
                "id": doc.id,
                "case_id": doc.case_id,
                "case_code": c.case_code if c else "",
                "case_title": c.title if c else "",
                "filename": doc.filename,
                "file_type": doc.file_type,
                "file_size": doc.file_size,
                "upload_status": doc.upload_status,
                "processing_status": doc.processing_status,
                "error_message": doc.error_message,
                "processing_time_ms": doc.processing_time_ms,
                "extracted_count": ext_count,
                "text_preview": (doc.raw_text or "")[:300],
                "uploaded_by": doc.uploaded_by,
                "created_at": doc.created_at.isoformat(),
            }
        )
    return result


@router.get("/samples")
def list_samples(user: User = Depends(get_current_user)):
    if not SAMPLES_DIR.exists():
        return []
    files = []
    for p in sorted(SAMPLES_DIR.iterdir()):
        if p.is_file():
            files.append({"filename": p.name, "size": p.stat().st_size, "file_type": p.suffix.lstrip(".")})
    return files


@router.get("/samples/{filename}")
def download_sample(filename: str):
    safe_name = Path(filename).name
    target = SAMPLES_DIR / safe_name
    if not target.exists() or not target.is_file():
        raise HTTPException(404, "Sample file not found")
    return FileResponse(path=str(target), filename=safe_name)


@router.post("/upload", status_code=201)
async def upload_document(
    case_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(404, "Selected case not found")

    filename = file.filename or "uploaded_file"
    raw_bytes = await file.read()
    file_type = detect_file_type(filename) or "unknown"

    try:
        parsed_type, extracted_text = extract_text_from_bytes(filename, raw_bytes)
        doc = Document(
            id=f"doc-{uuid.uuid4().hex[:8]}",
            case_id=case_id,
            filename=filename,
            file_type=parsed_type,
            file_size=len(raw_bytes),
            upload_status="uploaded",
            processing_status="pending",
            raw_text=extracted_text,
            error_message="",
            uploaded_by=user.username,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        write_audit(db, user, "document_upload", f"{filename} -> {case.case_code}")
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

    return {
        "id": doc.id,
        "case_id": doc.case_id,
        "case_code": case.case_code,
        "filename": doc.filename,
        "file_type": doc.file_type,
        "file_size": doc.file_size,
        "upload_status": doc.upload_status,
        "processing_status": doc.processing_status,
        "text_preview": doc.raw_text[:500],
        "raw_text": doc.raw_text,
        "created_at": doc.created_at.isoformat(),
    }


@router.post("/text", status_code=201)
def ingest_direct_text(
    payload: DirectTextCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    case = db.query(Case).filter(Case.id == payload.case_id).first()
    if not case:
        raise HTTPException(404, "Selected case not found")

    doc = Document(
        id=f"doc-{uuid.uuid4().hex[:8]}",
        case_id=payload.case_id,
        filename=payload.title.strip(),
        file_type="text",
        file_size=len(payload.raw_text.encode("utf-8")),
        upload_status="uploaded",
        processing_status="pending",
        raw_text=payload.raw_text.strip(),
        error_message="",
        uploaded_by=user.username,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    write_audit(db, user, "document_text_ingest", f"{doc.filename} -> {case.case_code}")
    return {
        "id": doc.id,
        "case_id": doc.case_id,
        "case_code": case.case_code,
        "filename": doc.filename,
        "file_type": doc.file_type,
        "file_size": doc.file_size,
        "upload_status": doc.upload_status,
        "processing_status": doc.processing_status,
        "text_preview": doc.raw_text[:500],
        "raw_text": doc.raw_text,
        "created_at": doc.created_at.isoformat(),
    }


@router.post("/{doc_id}/process")
def process_document(
    doc_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(404, "Document not found")
    if not doc.raw_text or not doc.raw_text.strip():
        doc.processing_status = "error"
        doc.error_message = "Document has no extractable text."
        db.commit()
        raise HTTPException(400, doc.error_message)

    nlp_result = extract_entities(doc.raw_text)

    # Replace previous pending extractions for this document to avoid duplicates on re-run
    db.query(ExtractedEntity).filter(
        ExtractedEntity.document_id == doc.id,
        ExtractedEntity.review_status == "pending",
    ).delete()

    created_rows = []
    for ent in nlp_result["entities"]:
        row = ExtractedEntity(
            id=f"ext-{uuid.uuid4().hex[:8]}",
            document_id=doc.id,
            case_id=doc.case_id,
            text=ent["text"][:255],
            normalized_text=ent["normalized_text"][:255],
            category=ent["category"],
            source_snippet=ent["source_snippet"][:1000],
            extraction_method=ent["extraction_method"],
            review_status="pending",
        )
        db.add(row)
        created_rows.append(row)

    doc.processing_status = "processed"
    doc.error_message = ""
    doc.processing_time_ms = nlp_result["processing_time_ms"]
    db.commit()

    write_audit(db, user, "document_process", f"{doc.filename}: {len(created_rows)} entities extracted")
    return {
        "document_id": doc.id,
        "processing_status": doc.processing_status,
        "processing_time_ms": doc.processing_time_ms,
        "extraction_method": nlp_result["extraction_method"],
        "confidence_note": nlp_result["confidence_note"],
        "preprocessing": nlp_result["preprocessing"],
        "category_counts": nlp_result["category_counts"],
        "relationships": nlp_result["relationships"],
        "extracted_entities": [
            {
                "id": r.id,
                "text": r.text,
                "normalized_text": r.normalized_text,
                "category": r.category,
                "source_snippet": r.source_snippet,
                "extraction_method": r.extraction_method,
                "review_status": r.review_status,
            }
            for r in created_rows
        ],
    }


@router.get("/{doc_id}")
def get_document(doc_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(404, "Document not found")
    extractions = db.query(ExtractedEntity).filter(ExtractedEntity.document_id == doc.id).all()
    return {
        "id": doc.id,
        "case_id": doc.case_id,
        "filename": doc.filename,
        "file_type": doc.file_type,
        "file_size": doc.file_size,
        "upload_status": doc.upload_status,
        "processing_status": doc.processing_status,
        "error_message": doc.error_message,
        "processing_time_ms": doc.processing_time_ms,
        "raw_text": doc.raw_text,
        "created_at": doc.created_at.isoformat(),
        "extracted_entities": [
            {
                "id": e.id,
                "text": e.text,
                "normalized_text": e.normalized_text,
                "category": e.category,
                "source_snippet": e.source_snippet,
                "extraction_method": e.extraction_method,
                "review_status": e.review_status,
                "corrected_text": e.corrected_text,
                "corrected_category": e.corrected_category,
                "saved_entity_id": e.saved_entity_id,
            }
            for e in extractions
        ],
    }


@router.delete("/{doc_id}")
def delete_document(
    doc_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(404, "Document not found")
    name = doc.filename
    db.query(ExtractedEntity).filter(ExtractedEntity.document_id == doc.id).delete()
    db.delete(doc)
    db.commit()
    write_audit(db, user, "document_delete", name)
    return {"deleted": True, "filename": name}
