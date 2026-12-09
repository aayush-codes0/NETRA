from __future__ import annotations

import csv
import io
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit import write_audit
from app.auth import get_current_user
from app.database import get_db
from app.graph_service import load_graph
from app.models import Case, Document, Entity, ExtractedEntity, Relationship, User
from app.nlp_service import evaluate_nlp_pipeline

router = APIRouter(prefix="/api/reports", tags=["reports"])


def _build_report_payload(db: Session, case_id: Optional[int] = None) -> dict:
    case_q = db.query(Case)
    doc_q = db.query(Document)
    ext_q = db.query(ExtractedEntity)
    ent_q = db.query(Entity)
    rel_q = db.query(Relationship)

    if case_id is not None:
        case_q = case_q.filter(Case.id == case_id)
        doc_q = doc_q.filter(Document.case_id == case_id)
        ext_q = ext_q.filter(ExtractedEntity.case_id == case_id)
        ent_q = ent_q.filter(Entity.case_id == case_id)
        rel_q = rel_q.filter(Relationship.case_id == case_id)

    cases = case_q.all()
    docs = doc_q.all()
    exts = ext_q.all()
    graph = load_graph(db, case_id=case_id)

    cat_dist: dict[str, int] = {}
    for e in ent_q.all():
        cat_dist[e.entity_type] = cat_dist.get(e.entity_type, 0) + 1

    review_counts = {"pending": 0, "approved": 0, "rejected": 0, "corrected": 0}
    for r in exts:
        review_counts[r.review_status] = review_counts.get(r.review_status, 0) + 1

    processed_docs = [d for d in docs if d.processing_status == "processed"]
    avg_ms = round(
        sum(d.processing_time_ms for d in processed_docs) / len(processed_docs), 2
    ) if processed_docs else 0.0

    eval_metrics = evaluate_nlp_pipeline()

    return {
        "generated_at": datetime.utcnow().isoformat(),
        "dataset_label": "SYNTHETIC ACADEMIC EVALUATION DATA",
        "case_filter": case_id,
        "case_summary": [
            {
                "id": c.id,
                "case_code": c.case_code,
                "title": c.title,
                "status": c.status,
                "entities": db.query(Entity).filter(Entity.case_id == c.id).count(),
                "documents": db.query(Document).filter(Document.case_id == c.id).count(),
                "relationships": db.query(Relationship).filter(Relationship.case_id == c.id).count(),
            }
            for c in cases
        ],
        "document_summary": {
            "total": len(docs),
            "processed": len(processed_docs),
            "pending": sum(1 for d in docs if d.processing_status == "pending"),
            "error": sum(1 for d in docs if d.processing_status == "error"),
            "avg_processing_time_ms": avg_ms,
        },
        "extraction_summary": {
            "total": len(exts),
            **review_counts,
        },
        "category_distribution": [
            {"category": k, "count": v}
            for k, v in sorted(cat_dist.items(), key=lambda x: x[1], reverse=True)
        ],
        "graph_summary": {
            "nodes": graph.number_of_nodes(),
            "edges": graph.number_of_edges(),
        },
        "nlp_evaluation": eval_metrics,
    }


@router.get("/summary")
def report_summary(
    case_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    write_audit(db, user, "report_view", f"case={case_id}" if case_id is not None else "all")
    return _build_report_payload(db, case_id=case_id)


@router.get("/export/csv")
def export_csv(
    case_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    data = _build_report_payload(db, case_id=case_id)
    write_audit(db, user, "report_export_csv", f"case={case_id}" if case_id is not None else "all")

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["NETRA Academic Evaluation Report (Synthetic Data)"])
    writer.writerow(["Generated At", data["generated_at"]])
    writer.writerow([])

    writer.writerow(["Case Summary"])
    writer.writerow(["Case Code", "Title", "Status", "Entities", "Documents", "Relationships"])
    for c in data["case_summary"]:
        writer.writerow([c["case_code"], c["title"], c["status"], c["entities"], c["documents"], c["relationships"]])
    writer.writerow([])

    writer.writerow(["Graph & Document Summary"])
    writer.writerow(["Graph Nodes", data["graph_summary"]["nodes"]])
    writer.writerow(["Graph Edges", data["graph_summary"]["edges"]])
    writer.writerow(["Total Documents", data["document_summary"]["total"]])
    writer.writerow(["Processed Documents", data["document_summary"]["processed"]])
    writer.writerow(["Avg Processing Time (ms)", data["document_summary"]["avg_processing_time_ms"]])
    writer.writerow([])

    ev = data["nlp_evaluation"]
    writer.writerow(["NLP Evaluation Metrics (Synthetic Benchmark)"])
    writer.writerow(["Extraction Method", ev["extraction_method"]])
    writer.writerow(["Precision", ev["precision"]])
    writer.writerow(["Recall", ev["recall"]])
    writer.writerow(["F1-Score", ev["f1_score"]])
    writer.writerow(["Avg Benchmark Processing Time (ms)", ev["avg_processing_time_ms"]])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="netra_evaluation_report.csv"'},
    )


@router.get("/export/pdf")
def export_pdf(
    case_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    data = _build_report_payload(db, case_id=case_id)
    write_audit(db, user, "report_export_pdf", f"case={case_id}" if case_id is not None else "all")

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    y = 750

    def draw_line(text: str, bold: bool = False, size: int = 10, gap: int = 16):
        nonlocal y
        if y < 60:
            c.showPage()
            y = 750
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.drawString(48, y, text[:105])
        y -= gap

    draw_line("NETRA - Academic Prototype Evaluation Report", bold=True, size=14, gap=20)
    draw_line(f"Generated: {data['generated_at']} | Dataset: {data['dataset_label']}", size=9, gap=22)

    draw_line("1. Graph & Document Processing Summary", bold=True, size=12, gap=18)
    draw_line(f"Graph Nodes: {data['graph_summary']['nodes']}   |   Graph Edges: {data['graph_summary']['edges']}")
    ds = data["document_summary"]
    draw_line(f"Documents: {ds['total']} total ({ds['processed']} processed, {ds['pending']} pending, {ds['error']} error)")
    draw_line(f"Average Document Processing Time: {ds['avg_processing_time_ms']} ms")
    es = data["extraction_summary"]
    draw_line(f"Extracted Mentions: {es['total']} (Approved: {es['approved']}, Corrected: {es['corrected']}, Pending: {es['pending']}, Rejected: {es['rejected']})", gap=22)

    draw_line("2. Case Summary", bold=True, size=12, gap=18)
    for cs in data["case_summary"]:
        draw_line(f"- {cs['case_code']} [{cs['status']}]: {cs['title']} (Entities: {cs['entities']}, Docs: {cs['documents']}, Links: {cs['relationships']})")
    y -= 8

    ev = data["nlp_evaluation"]
    draw_line("3. NLP Benchmark Evaluation (Synthetic Evaluation Dataset)", bold=True, size=12, gap=18)
    draw_line(f"Method: {ev['extraction_method']} | Documents Evaluated: {ev['total_documents']}")
    draw_line(f"Precision: {ev['precision']}  |  Recall: {ev['recall']}  |  F1-Score: {ev['f1_score']}  |  Avg Time: {ev['avg_processing_time_ms']} ms")
    for cat, m in ev["per_category"].items():
        draw_line(f"  * {cat}: P={m['precision']}, R={m['recall']}, F1={m['f1_score']} (TP={m['tp']}, FP={m['fp']}, FN={m['fn']})")

    c.save()
    return Response(
        content=buf.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="netra_evaluation_report.pdf"'},
    )
