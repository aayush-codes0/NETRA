from pathlib import Path
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.seed import seed_all

SAMPLES_DIR = Path(__file__).resolve().parents[2] / "sample_datasets"


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db)
    db.close()


def _auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"username": "investigator", "password": "investigator123"})
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_full_academic_workflow_and_exports():
    client = TestClient(app)
    headers = _auth_headers(client)

    # 1. Create a fictional case
    case_resp = client.post(
        "/api/cases",
        headers=headers,
        json={
            "title": "Test Lab Equipment Audit",
            "summary": "Synthetic test case for end-to-end verification.",
            "status": "open",
        },
    )
    assert case_resp.status_code == 201
    case_id = case_resp.json()["id"]

    # 2. Update case title & status
    upd_resp = client.put(
        f"/api/cases/{case_id}",
        headers=headers,
        json={"title": "Test Lab Equipment Audit (Updated)", "status": "in_review"},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["status"] == "in_review"

    # 3. Reject unsupported file format gracefully
    bad_resp = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"case_id": str(case_id)},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_resp.status_code == 400
    assert "Unsupported file format" in bad_resp.json()["detail"]

    # 4. Upload all supported sample formats (TXT, CSV, JSON, PDF, DOCX)
    for fname in [
        "missing_lab_equipment.txt",
        "inventory_discrepancies.csv",
        "delivery_manifest_conflict.json",
        "administrative_audit_report.pdf",
        "vendor_audit_memo.docx",
    ]:
        fpath = SAMPLES_DIR / fname
        assert fpath.exists(), f"Missing sample file {fname}"
        up = client.post(
            "/api/documents/upload",
            headers=headers,
            data={"case_id": str(case_id)},
            files={"file": (fname, fpath.read_bytes(), "application/octet-stream")},
        )
        assert up.status_code == 201, f"Failed uploading {fname}: {up.text}"

    # 5. Direct text input
    txt_resp = client.post(
        "/api/documents/text",
        headers=headers,
        json={
            "case_id": case_id,
            "title": "direct_memo.txt",
            "raw_text": "On 2026-03-12, Dr. Meenakshi Verma verified Digital Oscilloscope EQP-4012 at Block C Robotics Lab.",
        },
    )
    assert txt_resp.status_code == 201
    doc_id = txt_resp.json()["id"]

    # 6. Process document with NLP pipeline
    proc_resp = client.post(f"/api/documents/{doc_id}/process", headers=headers)
    assert proc_resp.status_code == 200
    proc_data = proc_resp.json()
    assert proc_data["processing_status"] == "processed"
    assert proc_data["extraction_method"] == "rule-based-ner"
    assert len(proc_data["extracted_entities"]) >= 3

    # 7. Approve, correct, and reject extractions
    exts = proc_data["extracted_entities"]
    r1 = client.patch(f"/api/nlp/extractions/{exts[0]['id']}", headers=headers, json={"review_status": "approved"})
    assert r1.status_code == 200
    r2 = client.patch(
        f"/api/nlp/extractions/{exts[1]['id']}",
        headers=headers,
        json={"review_status": "corrected", "corrected_text": exts[1]["normalized_text"], "corrected_category": exts[1]["category"]},
    )
    assert r2.status_code == 200
    if len(exts) > 2:
        r3 = client.patch(f"/api/nlp/extractions/{exts[2]['id']}", headers=headers, json={"review_status": "rejected"})
        assert r3.status_code == 200

    # 8. Save approved extractions to case graph
    save_resp = client.post("/api/nlp/extractions/save", headers=headers, json={"case_id": case_id})
    assert save_resp.status_code == 200
    assert save_resp.json()["saved_entities"] >= 2

    # 9. Verify case-scoped graph contains only this case's saved entities
    graph_resp = client.get(f"/api/graph?case_id={case_id}", headers=headers)
    assert graph_resp.status_code == 200
    assert len(graph_resp.json()["nodes"]) >= 2

    # 10. Verify dashboard stats & reports & exports
    dash = client.get("/api/dashboard", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["cases"] >= 7
    assert dash.json()["documents"] >= 6

    rep = client.get("/api/reports/summary", headers=headers)
    assert rep.status_code == 200
    ev = rep.json()["nlp_evaluation"]
    assert 0.0 <= ev["precision"] <= 1.0
    assert 0.0 <= ev["recall"] <= 1.0
    assert 0.0 <= ev["f1_score"] <= 1.0

    csv_resp = client.get("/api/reports/export/csv", headers=headers)
    assert csv_resp.status_code == 200
    assert "NETRA Academic Evaluation Report" in csv_resp.text

    pdf_resp = client.get("/api/reports/export/pdf", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF")

    # 11. Verify RBAC enforcement across investigator, supervisor, and admin
    assert client.get("/api/audit", headers=headers).status_code == 403
    assert client.delete(f"/api/cases/{case_id}", headers=headers).status_code == 403
    assert client.delete(f"/api/documents/{doc_id}", headers=headers).status_code == 403
    assert client.post("/api/ops/load-sample-dataset", headers=headers).status_code == 403

    sup_login = client.post("/api/auth/login", json={"username": "supervisor", "password": "supervisor123"})
    assert sup_login.status_code == 200
    sup_headers = {"Authorization": f"Bearer {sup_login.json()['access_token']}"}
    assert client.get("/api/audit", headers=sup_headers).status_code == 200
    assert client.delete(f"/api/documents/{doc_id}", headers=sup_headers).status_code == 403

    admin_login = client.post("/api/auth/login", json={"username": "admin", "password": "admin123"})
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    assert client.delete(f"/api/documents/{doc_id}", headers=admin_headers).status_code == 200

    # 12. Supervisor deletes test case cleanly
    del_resp = client.delete(f"/api/cases/{case_id}", headers=sup_headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
