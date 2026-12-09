from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy.orm import Session

from app.integrity import compute_hash
from app.models import AuditLog, Case, Document, Entity, Event, Evidence, ExtractedEntity, Relationship


def seed_classroom_datasets(db: Session) -> dict[str, int]:
    """Idempotently seed synthetic academic classroom cases (Cases 4, 5, 6) and sample documents."""
    created_cases = 0
    existing_codes = {c.case_code for c in db.query(Case).all()}

    def _e(id: str, name: str, entity_type: str, community: str, summary: str, location_label: str, case_id: int) -> Entity:
        return Entity(
            id=id,
            name=name,
            entity_type=entity_type,
            community=community,
            summary=summary,
            location_label=location_label,
            case_id=case_id,
            attributes_json=json.dumps({"dataset": "SYNTHETIC ACADEMIC DATASET", "synthetic": True}),
        )

    def _r(id: str, source: str, target: str, rel_type: str, description: str, occurred_on: str, case_id: int) -> Relationship:
        return Relationship(
            id=id,
            source_id=source,
            target_id=target,
            rel_type=rel_type,
            description=description,
            occurred_on=occurred_on,
            case_id=case_id,
            weight=1,
        )

    # ── CASE 4: Missing Research Equipment ──────────────────────────────────
    if "CASE-LAB-2026" not in existing_codes:
        c4 = Case(
            case_code="CASE-LAB-2026",
            title="Missing Research Equipment — Physics & Robotics Lab",
            summary="Synthetic academic audit investigating missing oscilloscopes, thermal cameras, and calibration logs in Block C.",
            status="open",
            opened_at=datetime(2026, 2, 14),
            dataset_label="SYNTHETIC ACADEMIC DATASET",
        )
        db.add(c4)
        db.flush()
        created_cases += 1

        ents4 = [
            _e("ent-meenakshi", "Dr. Meenakshi Verma", "person", "lab-audit", "Principal Investigator, Robotics Lab (Synthetic).", "Block C Robotics Lab", c4.id),
            _e("ent-rajesh", "Prof. Rajesh Kulkarni", "person", "lab-audit", "Department Head overseeing equipment procurement (Synthetic).", "Physics Wing", c4.id),
            _e("ent-suresh", "Suresh Nair", "person", "lab-audit", "Senior Lab Technician responsible for asset check-out (Synthetic).", "Block C Robotics Lab", c4.id),
            _e("ent-apex-sci", "Apex Scientific Instruments Pvt Ltd", "organization", "lab-audit", "Primary vendor supplying lab test instruments (Synthetic).", "Pune", c4.id),
            _e("ent-horizon-cal", "Horizon Calibration Labs", "organization", "lab-audit", "External calibration contractor (Synthetic).", "Pune", c4.id),
            _e("ent-central-stores", "Campus Central Stores", "organization", "lab-audit", "University central receiving & inventory office (Synthetic).", "Campus", c4.id),
            _e("ent-block-c", "Block C Robotics Lab", "location", "lab-audit", "Primary laboratory where equipment went missing (Synthetic).", "Campus North", c4.id),
            _e("ent-bay-4", "Warehouse Bay 4", "location", "lab-audit", "Overflow storage bay at Campus Central Stores (Synthetic).", "Campus South", c4.id),
            _e("ent-eqp-osc", "Digital Oscilloscope EQP-4012", "equipment", "lab-audit", "4-channel 500MHz oscilloscope reported missing on 2026-02-14 (Synthetic).", "Block C Robotics Lab", c4.id),
            _e("ent-eqp-thm", "Thermal Camera EQP-4019", "equipment", "lab-audit", "Infrared imaging unit missing from calibration shelf (Synthetic).", "Block C Robotics Lab", c4.id),
            _e("ent-eqp-spec", "Spectrum Analyzer ASSET-109", "equipment", "lab-audit", "RF analyzer transferred for calibration without return log (Synthetic).", "Horizon Calibration Labs", c4.id),
        ]
        db.add_all(ents4)

        rels4 = [
            _r("rel-lab-1", "ent-meenakshi", "ent-block-c", "LEADS", "Leads research in Block C Robotics Lab.", "2025-08-01", c4.id),
            _r("rel-lab-2", "ent-suresh", "ent-block-c", "WORKS_AT", "Maintains daily equipment register.", "2024-06-15", c4.id),
            _r("rel-lab-3", "ent-rajesh", "ent-central-stores", "APPROVES_FOR", "Approves department purchase orders.", "2025-01-10", c4.id),
            _r("rel-lab-4", "ent-eqp-osc", "ent-block-c", "REPORTED_MISSING", "Logged missing during 2026-02-14 audit.", "2026-02-14", c4.id),
            _r("rel-lab-5", "ent-eqp-osc", "ent-apex-sci", "SUPPLIED_BY", "Original vendor on PO-2025-118.", "2025-03-11", c4.id),
            _r("rel-lab-6", "ent-eqp-thm", "ent-suresh", "ASSIGNED_TO", "Last signed out by lab technician.", "2026-02-10", c4.id),
            _r("rel-lab-7", "ent-eqp-thm", "ent-bay-4", "LOCATED_AT", "Conflicting entry shows transfer to Bay 4.", "2026-02-12", c4.id),
            _r("rel-lab-8", "ent-eqp-spec", "ent-horizon-cal", "SENT_TO", "Sent for annual calibration.", "2026-01-28", c4.id),
            _r("rel-lab-9", "ent-rajesh", "ent-eqp-spec", "AUTHORIZED", "Authorized calibration transfer.", "2026-01-28", c4.id),
            _r("rel-lab-10", "ent-central-stores", "ent-bay-4", "OPERATES", "Manages storage bay 4.", "2024-01-01", c4.id),
        ]
        db.add_all(rels4)

        ev4 = Evidence(
            id="ev-lab-memo",
            title="Block C Equipment Audit Memo (Synthetic)",
            body="Synthetic audit memo: Dr. Meenakshi Verma reported Digital Oscilloscope EQP-4012 and Thermal Camera EQP-4019 missing from Block C Robotics Lab on 2026-02-14.",
            source_ref="SYN-LAB-2026-01",
            recorded_at="2026-02-14T10:30:00",
            case_id=c4.id,
            relationship_id="rel-lab-4",
            entity_ids_csv="ent-meenakshi,ent-eqp-osc,ent-eqp-thm,ent-block-c",
            integrity_hash="pending",
            is_integrity_drill=0,
        )
        ev4.integrity_hash = compute_hash(ev4)
        db.add(ev4)

        db.add(Event(
            id="evt-lab-audit",
            title="Block C Quarterly Inventory Check",
            description="Physical verification revealed 2 missing instruments and 1 unreturned calibration unit.",
            occurred_on="2026-02-14",
            location_label="Block C Robotics Lab",
            case_id=c4.id,
            entity_ids_csv="ent-meenakshi,ent-suresh,ent-eqp-osc",
        ))

        doc4 = Document(
            id="doc-lab-initial",
            case_id=c4.id,
            filename="missing_lab_equipment.txt",
            file_type="txt",
            file_size=512,
            upload_status="uploaded",
            processing_status="processed",
            raw_text=(
                "SYNTHETIC INCIDENT REPORT - CASE-LAB-2026\n"
                "On 2026-02-14, Dr. Meenakshi Verma reported a missing Digital Oscilloscope EQP-4012 "
                "and Thermal Camera EQP-4019 from Block C Robotics Lab. Lab Technician Suresh Nair "
                "noted that Spectrum Analyzer ASSET-109 was sent to Horizon Calibration Labs in Pune "
                "on 2026-01-28. Original equipment was supplied by Apex Scientific Instruments Pvt Ltd "
                "through Campus Central Stores at Warehouse Bay 4."
            ),
            processing_time_ms=4,
            uploaded_by="investigator",
        )
        db.add(doc4)
        db.flush()

        db.add_all([
            ExtractedEntity(
                id="ext-seed-1",
                document_id=doc4.id,
                case_id=c4.id,
                text="Dr. Meenakshi Verma",
                normalized_text="Dr. Meenakshi Verma",
                category="person",
                source_snippet="On 2026-02-14, Dr. Meenakshi Verma reported a missing Digital Oscilloscope EQP-4012...",
                extraction_method="rule-based-ner",
                review_status="approved",
                saved_entity_id="ent-meenakshi",
            ),
            ExtractedEntity(
                id="ext-seed-2",
                document_id=doc4.id,
                case_id=c4.id,
                text="Apex Scientific Instruments Pvt Ltd",
                normalized_text="Apex Scientific Instruments Pvt Ltd",
                category="organization",
                source_snippet="Original equipment was supplied by Apex Scientific Instruments Pvt Ltd...",
                extraction_method="rule-based-ner",
                review_status="approved",
                saved_entity_id="ent-apex-sci",
            ),
            ExtractedEntity(
                id="ext-seed-3",
                document_id=doc4.id,
                case_id=c4.id,
                text="Digital Oscilloscope EQP-4012",
                normalized_text="Digital Oscilloscope",
                category="equipment",
                source_snippet="...reported a missing Digital Oscilloscope EQP-4012 and Thermal Camera EQP-4019...",
                extraction_method="rule-based-ner",
                review_status="pending",
            ),
        ])

    # ── CASE 5: Inventory & Supplier Discrepancies ──────────────────────────
    if "CASE-INV-2026" not in existing_codes:
        c5 = Case(
            case_code="CASE-INV-2026",
            title="Inventory & Duplicate Supplier Record Review",
            summary="Synthetic audit of duplicate vendor entries, incorrect delivery manifests, and conflicting receiving logs.",
            status="in_review",
            opened_at=datetime(2026, 3, 2),
            dataset_label="SYNTHETIC ACADEMIC DATASET",
        )
        db.add(c5)
        db.flush()
        created_cases += 1

        ents5 = [
            _e("ent-ananya", "Ananya Deshmukh", "person", "inv-audit", "Procurement Officer reviewing duplicate vendor codes (Synthetic).", "Admin Block", c5.id),
            _e("ent-karanveer", "Karanveer Singh", "person", "inv-audit", "Receiving Clerk at Central Stores (Synthetic).", "Warehouse Bay 2", c5.id),
            _e("ent-priya-m", "Priya Menon", "person", "inv-audit", "Accounts Auditor flagging invoice mismatch (Synthetic).", "Finance Wing", c5.id),
            _e("ent-vertex-1", "Vertex Microelectronics Pvt Ltd", "organization", "inv-audit", "Registered vendor record #V-104 (Synthetic).", "Bengaluru", c5.id),
            _e("ent-vertex-2", "Vertex Micro-Electronics Ltd", "organization", "inv-audit", "Duplicate vendor entry #V-209 with altered GST code (Synthetic).", "Bengaluru", c5.id),
            _e("ent-east-log", "Eastern Campus Logistics", "organization", "inv-audit", "Courier contractor listed on DEL-2044 (Synthetic).", "Hyderabad", c5.id),
            _e("ent-bay-2", "Warehouse Bay 2", "location", "inv-audit", "Receiving dock with conflicting manifest timestamps (Synthetic).", "Campus South", c5.id),
            _e("ent-del-2044", "Delivery Manifest DEL-2044", "identifier", "inv-audit", "Manifest listing 12 GPU Workstations instead of 8 delivered (Synthetic).", "Warehouse Bay 2", c5.id),
            _e("ent-inv-9910", "Invoice INV-9910", "transaction", "inv-audit", "Billed under duplicate supplier Vertex Micro-Electronics Ltd (Synthetic).", "", c5.id),
        ]
        db.add_all(ents5)

        rels5 = [
            _r("rel-inv-1", "ent-ananya", "ent-vertex-1", "AUDITS", "Verified primary vendor registration.", "2026-03-02", c5.id),
            _r("rel-inv-2", "ent-vertex-1", "ent-vertex-2", "DUPLICATE_OF", "Potential duplicate supplier record.", "2026-03-03", c5.id),
            _r("rel-inv-3", "ent-priya-m", "ent-inv-9910", "FLAGGED", "Flagged duplicate billing on INV-9910.", "2026-03-04", c5.id),
            _r("rel-inv-4", "ent-inv-9910", "ent-vertex-2", "BILLED_BY", "Invoice issued under duplicate vendor.", "2026-03-01", c5.id),
            _r("rel-inv-5", "ent-karanveer", "ent-del-2044", "SIGNED", "Signed receiving manifest at Bay 2.", "2026-02-28", c5.id),
            _r("rel-inv-6", "ent-east-log", "ent-del-2044", "DELIVERED", "Transported consignment DEL-2044.", "2026-02-28", c5.id),
            _r("rel-inv-7", "ent-del-2044", "ent-bay-2", "RECEIVED_AT", "Logged at Warehouse Bay 2.", "2026-02-28", c5.id),
        ]
        db.add_all(rels5)

    # ── CASE 6: Larger Multi-Department Audit Dataset ───────────────────────
    if "CASE-ARCHIVE-2026" not in existing_codes:
        c6 = Case(
            case_code="CASE-ARCHIVE-2026",
            title="Multi-Department IT & Lab Asset Reconciliation",
            summary="Larger synthetic dataset (16 entities, 18 links) for testing graph layouts, filtering, and scalability.",
            status="closed",
            opened_at=datetime(2026, 1, 15),
            dataset_label="SYNTHETIC ACADEMIC DATASET",
        )
        db.add(c6)
        db.flush()
        created_cases += 1

        ents6 = [
            _e("ent-l1", "Dr. Arvind Nair", "person", "dept-audit", "Dean of Research Infrastructure (Synthetic).", "Admin Block", c6.id),
            _e("ent-l2", "Neha Kulkarni", "person", "dept-audit", "IT Asset Manager (Synthetic).", "Server Room", c6.id),
            _e("ent-l3", "Rohan Verma", "person", "dept-audit", "Network Engineer (Synthetic).", "Server Room", c6.id),
            _e("ent-l4", "Sneha Joshi", "person", "dept-audit", "Procurement Analyst (Synthetic).", "Procurement Cell", c6.id),
            _e("ent-l5", "Vikramaditya Rao", "person", "dept-audit", "External Auditor (Synthetic).", "Audit Wing", c6.id),
            _e("ent-o1", "Nova Compute Systems", "organization", "dept-audit", "Server hardware supplier (Synthetic).", "Bengaluru", c6.id),
            _e("ent-o2", "Deccan Fiber Networks", "organization", "dept-audit", "Campus network contractor (Synthetic).", "Pune", c6.id),
            _e("ent-o3", "Procurement Cell", "organization", "dept-audit", "Central purchasing unit (Synthetic).", "Admin Block", c6.id),
            _e("ent-o4", "Audit Wing", "organization", "dept-audit", "Internal compliance team (Synthetic).", "Admin Block", c6.id),
            _e("ent-loc1", "Central Server Room", "location", "dept-audit", "Primary data center (Synthetic).", "Block A", c6.id),
            _e("ent-loc2", "Engineering Annex", "location", "dept-audit", "Secondary compute lab (Synthetic).", "Block D", c6.id),
            _e("ent-loc3", "Admin Block", "location", "dept-audit", "Administrative headquarters (Synthetic).", "Campus Core", c6.id),
            _e("ent-eq1", "GPU Workstation GW-12", "equipment", "dept-audit", "High-memory compute node (Synthetic).", "Central Server Room", c6.id),
            _e("ent-eq2", "Network Switch NS-88", "equipment", "dept-audit", "Core 48-port managed switch (Synthetic).", "Engineering Annex", c6.id),
            _e("ent-eq3", "Storage Array SA-04", "equipment", "dept-audit", "NAS backup appliance (Synthetic).", "Central Server Room", c6.id),
            _e("ent-id1", "PO-2026-0041", "identifier", "dept-audit", "Consolidated IT purchase order (Synthetic).", "Procurement Cell", c6.id),
        ]
        db.add_all(ents6)

        rels6 = [
            _r("rel-a1", "ent-l1", "ent-loc3", "BASED_AT", "Office in Admin Block.", "2025-01-01", c6.id),
            _r("rel-a2", "ent-l1", "ent-o4", "OVERSEES", "Reviews audit findings.", "2026-01-15", c6.id),
            _r("rel-a3", "ent-l2", "ent-loc1", "MANAGES", "Manages Central Server Room.", "2024-05-01", c6.id),
            _r("rel-a4", "ent-l3", "ent-loc1", "WORKS_AT", "Maintains campus switches.", "2024-07-01", c6.id),
            _r("rel-a5", "ent-l3", "ent-eq2", "CONFIGURED", "Configured Network Switch NS-88.", "2026-01-18", c6.id),
            _r("rel-a6", "ent-l4", "ent-o3", "WORKS_AT", "Processes vendor POs.", "2023-09-01", c6.id),
            _r("rel-a7", "ent-l4", "ent-id1", "ISSUED", "Issued PO-2026-0041.", "2026-01-10", c6.id),
            _r("rel-a8", "ent-l5", "ent-o4", "LEADS", "Leads compliance review.", "2026-01-20", c6.id),
            _r("rel-a9", "ent-o1", "ent-id1", "FULFILLED", "Supplied hardware under PO-2026-0041.", "2026-01-14", c6.id),
            _r("rel-a10", "ent-o1", "ent-eq1", "SUPPLIED", "Supplied GPU Workstation GW-12.", "2026-01-14", c6.id),
            _r("rel-a11", "ent-o1", "ent-eq3", "SUPPLIED", "Supplied Storage Array SA-04.", "2026-01-14", c6.id),
            _r("rel-a12", "ent-o2", "ent-eq2", "SUPPLIED", "Supplied Network Switch NS-88.", "2026-01-16", c6.id),
            _r("rel-a13", "ent-eq1", "ent-loc1", "INSTALLED_AT", "Installed in Central Server Room.", "2026-01-15", c6.id),
            _r("rel-a14", "ent-eq3", "ent-loc1", "INSTALLED_AT", "Installed in Central Server Room.", "2026-01-15", c6.id),
            _r("rel-a15", "ent-eq2", "ent-loc2", "INSTALLED_AT", "Installed in Engineering Annex.", "2026-01-18", c6.id),
            _r("rel-a16", "ent-l2", "ent-eq1", "VERIFIED", "Verified serial number.", "2026-01-22", c6.id),
            _r("rel-a17", "ent-l5", "ent-id1", "AUDITED", "Audited PO-2026-0041.", "2026-01-25", c6.id),
            _r("rel-a18", "ent-o3", "ent-loc3", "LOCATED_AT", "Located in Admin Block.", "2023-01-01", c6.id),
        ]
        db.add_all(rels6)

    if created_cases > 0:
        db.add(AuditLog(
            username="system",
            action="seed_classroom",
            detail=f"Seeded {created_cases} synthetic academic classroom cases.",
        ))
        db.commit()

    return {"created_cases": created_cases}
