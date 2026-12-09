from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy.orm import Session

from app.auth import hash_password
from app.classroom_seed import seed_classroom_datasets
from app.integrity import compute_hash
from app.models import AuditLog, Case, Document, Entity, Event, Evidence, ExtractedEntity, Relationship, User


def seed_if_empty(db: Session) -> None:
    if db.query(User).first():
        return
    seed_all(db)


def seed_all(db: Session) -> None:
    db.query(ExtractedEntity).delete()
    db.query(Document).delete()
    db.query(AuditLog).delete()
    db.query(Evidence).delete()
    db.query(Event).delete()
    db.query(Relationship).delete()
    db.query(Entity).delete()
    db.query(Case).delete()
    db.query(User).delete()
    db.commit()

    users = [
        User(
            username="investigator",
            display_name="A. Sharma",
            role="investigator",
            password_hash=hash_password("investigator123"),
        ),
        User(
            username="supervisor",
            display_name="R. Iyer",
            role="supervisor",
            password_hash=hash_password("supervisor123"),
        ),
        User(
            username="admin",
            display_name="NETRA Admin",
            role="admin",
            password_hash=hash_password("admin123"),
        ),
    ]
    db.add_all(users)

    harbor = Case(
        id=1,
        case_code="CASE-HARBOR-2025",
        title="Harbor trade association review",
        summary="Synthetic file covering Mumbai port-linked trade entities and associated records.",
        status="open",
        opened_at=datetime(2025, 3, 1),
    )
    inland = Case(
        id=2,
        case_code="CASE-INLAND-2025",
        title="Inland logistics association review",
        summary="Synthetic file covering Delhi NCR logistics entities and associated records.",
        status="open",
        opened_at=datetime(2025, 3, 12),
    )
    bridge = Case(
        id=3,
        case_code="CASE-BRIDGE-2025",
        title="Cross-cluster coordination review",
        summary="Synthetic file opened after graph analysis indicated a low-degree coordination path.",
        status="open",
        opened_at=datetime(2025, 4, 4),
    )
    db.add_all([harbor, inland, bridge])
    db.flush()

    entities = [
        # Harbor cluster
        _e("ent-arjun", "Arjun Malhotra", "person", "harbor", "Trade principal associated with Harbor Imports.", "Bandra, Mumbai", 1),
        _e("ent-vikram", "Vikram Shah", "person", "harbor", "Director listed for Harbor Imports.", "South Mumbai", 1),
        _e("ent-neha", "Neha Kapoor", "person", "harbor", "Operations contact at Western Shell Trading.", "Andheri, Mumbai", 1),
        _e("ent-sameer", "Sameer Qureshi", "person", "harbor", "Customs brokerage associate.", "Navi Mumbai", 1),
        _e("ent-leela", "Leela D'Souza", "person", "harbor", "Warehouse supervisor.", "Andheri East", 1),
        _e("ent-harbor-imports", "Harbor Imports Pvt Ltd", "organization", "harbor", "Import firm using JNPT for container traffic.", "Navi Mumbai", 1),
        _e("ent-western-shell", "Western Shell Trading LLP", "organization", "harbor", "Trading intermediary invoiced by Harbor Imports.", "Andheri East", 1),
        _e("ent-gateway", "Gateway Customs Brokers", "organization", "harbor", "Brokerage handling filings for Harbor Imports.", "JNPT corridor", 1),
        _e("ent-jnpt", "JNPT Port", "location", "harbor", "Container terminal associated with Harbor shipments.", "Navi Mumbai", 1),
        _e("ent-andheri-wh", "Andheri East warehouse", "location", "harbor", "Storage site used by Western Shell.", "Andheri East", 1),
        _e("ent-bandra", "Bandra residence", "location", "harbor", "Residential address associated with Arjun Malhotra.", "Bandra", 1),
        _e("ent-evt-discharge", "Container discharge 19 Mar 2025", "event", "harbor", "Discharge record for a Harbor Imports container.", "JNPT", 1),
        _e("ent-txn-swift", "SWIFT payment HARBOR-7741", "transaction", "harbor", "Payment from Harbor Imports to Western Shell.", "", 1),
        _e("ent-case-harbor", "CASE-HARBOR-2025", "case", "harbor", "Synthetic harbor review file.", "Mumbai", 1),
        # Inland cluster
        _e("ent-kavita", "Kavita Sen", "person", "inland", "Dispatch coordinator at Inland Freight Co.", "Delhi NCR", 2),
        _e("ent-rohan", "Rohan Gupta", "person", "inland", "Operations lead at Inland Freight Co.", "Ghaziabad", 2),
        _e("ent-amit", "Amit Bansal", "person", "inland", "Yard manager associated with NCR Dispatch Hub.", "Okhla", 2),
        _e("ent-meera", "Meera Iyer", "person", "inland", "Accounts associate at Yamuna Warehousing.", "Mayur Vihar", 2),
        _e("ent-dev", "Dev Prakash", "person", "inland", "Driver dispatcher.", "Ghaziabad", 2),
        _e("ent-inland-freight", "Inland Freight Co", "organization", "inland", "NCR logistics firm handling container haulage.", "Okhla", 2),
        _e("ent-ncr-hub", "NCR Dispatch Hub", "organization", "inland", "Dispatch cooperative used by Inland Freight.", "Okhla ICD", 2),
        _e("ent-yamuna", "Yamuna Warehousing", "organization", "inland", "Bonded storage partner.", "Delhi", 2),
        _e("ent-okhla", "Okhla ICD", "location", "inland", "Inland container depot.", "South Delhi", 2),
        _e("ent-ghaziabad", "Ghaziabad yard", "location", "inland", "Staging yard for NCR haulage.", "Ghaziabad", 2),
        _e("ent-cp-office", "Connaught Place office", "location", "inland", "Registered office used by Inland Freight.", "New Delhi", 2),
        _e("ent-evt-convoy", "Night convoy 02 Apr 2025", "event", "inland", "Convoy movement recorded by Inland Freight.", "Okhla–Ghaziabad", 2),
        _e("ent-txn-ncr", "Settlement NCR-2209", "transaction", "inland", "Settlement between Inland Freight and NCR Dispatch Hub.", "", 2),
        _e("ent-case-inland", "CASE-INLAND-2025", "case", "inland", "Synthetic inland review file.", "Delhi", 2),
        # Bridge (intentionally sparse)
        _e("ent-priya", "Priya Nair", "person", "bridge", "Independent coordination consultant with few recorded ties.", "Bhopal", 3),
        _e("ent-horizon", "Horizon Trade Services", "organization", "bridge", "Small logistics coordination firm appearing in both clusters' paperwork.", "Bhopal", 3),
        _e("ent-bhopal", "Bhopal transit godown", "location", "bridge", "Transit shed referenced on Horizon job sheets.", "Bhopal", 3),
        _e("ent-evt-call", "Coordination call 28 Mar 2025", "event", "bridge", "Call record linking Harbor and Inland through Horizon.", "Remote / Bhopal", 3),
        _e("ent-txn-horizon", "Consulting invoice HZN-118", "transaction", "bridge", "Invoice issued by Horizon Trade Services.", "", 3),
        _e("ent-case-bridge", "CASE-BRIDGE-2025", "case", "bridge", "Synthetic cross-cluster file.", "Multi-city", 3),
    ]
    db.add_all(entities)

    rels = [
        _r("rel-arjun-harbor", "ent-arjun", "ent-harbor-imports", "WORKS_AT", "Arjun Malhotra is listed as trade principal.", "2023-06-01", 1),
        _r("rel-vikram-harbor", "ent-vikram", "ent-harbor-imports", "DIRECTS", "Director listing on MCA extract (synthetic).", "2022-01-15", 1),
        _r("rel-neha-western", "ent-neha", "ent-western-shell", "WORKS_AT", "Operations contact.", "2024-02-01", 1),
        _r("rel-sameer-gateway", "ent-sameer", "ent-gateway", "WORKS_AT", "Broker associate.", "2021-11-01", 1),
        _r("rel-leela-wh", "ent-leela", "ent-andheri-wh", "SUPERVISES", "Warehouse supervisor.", "2020-08-01", 1),
        _r("rel-harbor-jnpt", "ent-harbor-imports", "ent-jnpt", "SHIPS_THROUGH", "Repeated container filings.", "2024-11-01", 1),
        _r("rel-western-wh", "ent-western-shell", "ent-andheri-wh", "USES_SITE", "Goods staged at Andheri East warehouse.", "2024-09-12", 1),
        _r("rel-arjun-bandra", "ent-arjun", "ent-bandra", "RESIDES_AT", "Address on KYC extract (synthetic).", "2019-04-01", 1),
        _r("rel-harbor-western", "ent-harbor-imports", "ent-western-shell", "CONTRACTS", "Service invoices between the firms.", "2025-01-20", 1),
        _r("rel-gateway-harbor", "ent-gateway", "ent-harbor-imports", "CLEARS_FOR", "Customs filings on Harbor consignments.", "2024-12-03", 1),
        _r("rel-evt-arjun", "ent-evt-discharge", "ent-arjun", "INVOLVES", "Named on discharge paperwork.", "2025-03-19", 1),
        _r("rel-evt-harbor", "ent-evt-discharge", "ent-harbor-imports", "INVOLVES", "Consignee on discharge paperwork.", "2025-03-19", 1),
        _r("rel-evt-jnpt", "ent-evt-discharge", "ent-jnpt", "OCCURRED_AT", "Terminal of discharge.", "2025-03-19", 1),
        _r("rel-txn-harbor", "ent-txn-swift", "ent-harbor-imports", "ORIGINATES_FROM", "Debit party.", "2025-03-21", 1),
        _r("rel-txn-western", "ent-txn-swift", "ent-western-shell", "PAYS", "Credit party.", "2025-03-21", 1),
        _r("rel-case-h-arjun", "ent-case-harbor", "ent-arjun", "ASSOCIATED_WITH", "Subject of harbor review.", "2025-03-01", 1),
        _r("rel-case-h-org", "ent-case-harbor", "ent-harbor-imports", "ASSOCIATED_WITH", "Primary organization in harbor review.", "2025-03-01", 1),
        _r("rel-kavita-inland", "ent-kavita", "ent-inland-freight", "WORKS_AT", "Dispatch coordinator.", "2022-09-01", 2),
        _r("rel-rohan-inland", "ent-rohan", "ent-inland-freight", "MANAGES", "Operations lead.", "2021-04-01", 2),
        _r("rel-amit-hub", "ent-amit", "ent-ncr-hub", "WORKS_AT", "Yard manager.", "2023-01-10", 2),
        _r("rel-meera-yamuna", "ent-meera", "ent-yamuna", "WORKS_AT", "Accounts associate.", "2024-05-01", 2),
        _r("rel-dev-yard", "ent-dev", "ent-ghaziabad", "DISPATCHES_FROM", "Driver dispatcher.", "2023-07-01", 2),
        _r("rel-inland-okhla", "ent-inland-freight", "ent-okhla", "OPERATES_AT", "ICD filings.", "2024-08-01", 2),
        _r("rel-hub-okhla", "ent-ncr-hub", "ent-okhla", "LOCATED_AT", "Hub adjacent to ICD.", "2020-01-01", 2),
        _r("rel-yamuna-okhla", "ent-yamuna", "ent-okhla", "NEAR", "Warehouse used with ICD traffic.", "2022-03-01", 2),
        _r("rel-inland-cp", "ent-inland-freight", "ent-cp-office", "REGISTERED_AT", "Registered office.", "2018-02-01", 2),
        _r("rel-inland-hub", "ent-inland-freight", "ent-ncr-hub", "CONTRACTS", "Haulage subcontracting.", "2025-02-14", 2),
        _r("rel-inland-yamuna", "ent-inland-freight", "ent-yamuna", "STORES_WITH", "Bonded storage.", "2024-10-02", 2),
        _r("rel-convoy-kavita", "ent-evt-convoy", "ent-kavita", "COORDINATED_BY", "Dispatch sign-off.", "2025-04-02", 2),
        _r("rel-convoy-inland", "ent-evt-convoy", "ent-inland-freight", "INVOLVES", "Operating company.", "2025-04-02", 2),
        _r("rel-convoy-okhla", "ent-evt-convoy", "ent-okhla", "DEPARTED_FROM", "Origin ICD.", "2025-04-02", 2),
        _r("rel-txn-inland", "ent-txn-ncr", "ent-inland-freight", "ORIGINATES_FROM", "Paying party.", "2025-04-03", 2),
        _r("rel-txn-hub", "ent-txn-ncr", "ent-ncr-hub", "PAYS", "Receiving party.", "2025-04-03", 2),
        _r("rel-case-i-kavita", "ent-case-inland", "ent-kavita", "ASSOCIATED_WITH", "Subject of inland review.", "2025-03-12", 2),
        _r("rel-case-i-org", "ent-case-inland", "ent-inland-freight", "ASSOCIATED_WITH", "Primary organization in inland review.", "2025-03-12", 2),
        # Hidden bridge — sparse, real, not UI-hardcoded
        _r("rel-priya-horizon", "ent-priya", "ent-horizon", "ADVISES", "Consultant of record for Horizon Trade Services.", "2024-11-20", 3),
        _r("rel-horizon-bhopal", "ent-horizon", "ent-bhopal", "USES_SITE", "Transit godown on job sheets.", "2024-12-01", 3),
        _r("rel-horizon-harbor", "ent-horizon", "ent-harbor-imports", "COORDINATES_WITH", "Horizon appears on Harbor coordination notes.", "2025-03-28", 3, 2),
        _r("rel-horizon-inland", "ent-horizon", "ent-inland-freight", "COORDINATES_WITH", "Horizon appears on Inland coordination notes.", "2025-03-28", 3, 2),
        _r("rel-call-priya", "ent-evt-call", "ent-priya", "CHAIRED_BY", "Call chaired by Priya Nair.", "2025-03-28", 3),
        _r("rel-call-horizon", "ent-evt-call", "ent-horizon", "CONCERNS", "Horizon is the coordinating firm on the call.", "2025-03-28", 3),
        _r("rel-call-arjun", "ent-evt-call", "ent-arjun", "ATTENDED_BY", "Arjun Malhotra attended for Harbor Imports.", "2025-03-28", 3),
        _r("rel-call-kavita", "ent-evt-call", "ent-kavita", "ATTENDED_BY", "Kavita Sen attended for Inland Freight.", "2025-03-28", 3),
        _r("rel-inv-horizon", "ent-txn-horizon", "ent-horizon", "ISSUED_BY", "Invoice issuer.", "2025-03-30", 3),
        _r("rel-inv-harbor", "ent-txn-horizon", "ent-harbor-imports", "BILLED_TO", "Harbor share of coordination fee.", "2025-03-30", 3),
        _r("rel-inv-inland", "ent-txn-horizon", "ent-inland-freight", "BILLED_TO", "Inland share of coordination fee.", "2025-03-30", 3),
        _r("rel-case-b-priya", "ent-case-bridge", "ent-priya", "ASSOCIATED_WITH", "Consultant named in cross-cluster review.", "2025-04-04", 3),
        _r("rel-case-b-horizon", "ent-case-bridge", "ent-horizon", "ASSOCIATED_WITH", "Coordination firm in cross-cluster review.", "2025-04-04", 3),
    ]
    db.add_all(rels)

    events = [
        Event(
            id="evt-discharge",
            title="Container discharge",
            description="Synthetic terminal record for Harbor Imports cargo at JNPT.",
            occurred_on="2025-03-19",
            location_label="JNPT Port",
            case_id=1,
            entity_ids_csv="ent-arjun,ent-harbor-imports,ent-jnpt",
        ),
        Event(
            id="evt-call",
            title="Cross-cluster coordination call",
            description="Synthetic call note. Harbor and Inland participants with Horizon facilitation.",
            occurred_on="2025-03-28",
            location_label="Remote / Bhopal",
            case_id=3,
            entity_ids_csv="ent-priya,ent-horizon,ent-arjun,ent-kavita",
        ),
        Event(
            id="evt-convoy",
            title="Night convoy",
            description="Synthetic dispatch log for Inland Freight movement Okhla to Ghaziabad.",
            occurred_on="2025-04-02",
            location_label="Okhla ICD",
            case_id=2,
            entity_ids_csv="ent-kavita,ent-inland-freight,ent-okhla",
        ),
    ]
    db.add_all(events)

    evidence_specs = [
        dict(
            id="ev-harbor-kyc",
            title="KYC extract — Arjun Malhotra",
            body="Synthetic KYC associating Arjun Malhotra with Harbor Imports and a Bandra address.",
            source_ref="SYN-KYC-001",
            recorded_at="2025-03-02T09:00:00",
            case_id=1,
            relationship_id="rel-arjun-harbor",
            entity_ids_csv="ent-arjun,ent-harbor-imports,ent-bandra",
        ),
        dict(
            id="ev-harbor-contract",
            title="Service contract Harbor–Western Shell",
            body="Synthetic contract excerpt describing invoicing between Harbor Imports and Western Shell Trading.",
            source_ref="SYN-CTR-014",
            recorded_at="2025-01-20T11:30:00",
            case_id=1,
            relationship_id="rel-harbor-western",
            entity_ids_csv="ent-harbor-imports,ent-western-shell",
        ),
        dict(
            id="ev-jnpt-bill",
            title="Terminal bill of lading excerpt",
            body="Synthetic BL excerpt naming Harbor Imports at JNPT on 19 Mar 2025.",
            source_ref="SYN-BL-19MAR",
            recorded_at="2025-03-19T16:40:00",
            case_id=1,
            relationship_id="rel-harbor-jnpt",
            entity_ids_csv="ent-harbor-imports,ent-jnpt,ent-evt-discharge",
        ),
        dict(
            id="ev-inland-hr",
            title="HR note — Kavita Sen",
            body="Synthetic HR note listing Kavita Sen as dispatch coordinator at Inland Freight Co.",
            source_ref="SYN-HR-088",
            recorded_at="2025-03-12T10:15:00",
            case_id=2,
            relationship_id="rel-kavita-inland",
            entity_ids_csv="ent-kavita,ent-inland-freight",
        ),
        dict(
            id="ev-convoy-log",
            title="Dispatch log 02 Apr 2025",
            body="Synthetic convoy log signed off by Kavita Sen for Inland Freight from Okhla ICD.",
            source_ref="SYN-DSP-0402",
            recorded_at="2025-04-02T23:10:00",
            case_id=2,
            relationship_id="rel-convoy-kavita",
            entity_ids_csv="ent-kavita,ent-inland-freight,ent-okhla",
        ),
        dict(
            id="ev-horizon-harbor",
            title="Horizon job sheet — Harbor",
            body="Synthetic job sheet showing Horizon Trade Services coordinating with Harbor Imports on 28 Mar 2025.",
            source_ref="SYN-HZN-HARBOR",
            recorded_at="2025-03-28T18:00:00",
            case_id=3,
            relationship_id="rel-horizon-harbor",
            entity_ids_csv="ent-horizon,ent-harbor-imports,ent-priya",
        ),
        dict(
            id="ev-horizon-inland",
            title="Horizon job sheet — Inland",
            body="Synthetic job sheet showing Horizon Trade Services coordinating with Inland Freight Co on 28 Mar 2025.",
            source_ref="SYN-HZN-INLAND",
            recorded_at="2025-03-28T18:05:00",
            case_id=3,
            relationship_id="rel-horizon-inland",
            entity_ids_csv="ent-horizon,ent-inland-freight,ent-kavita",
        ),
        dict(
            id="ev-call-notes",
            title="Call notes 28 Mar 2025",
            body="Synthetic notes: Priya Nair chaired a coordination call attended by Arjun Malhotra and Kavita Sen.",
            source_ref="SYN-CALL-0328",
            recorded_at="2025-03-28T19:20:00",
            case_id=3,
            relationship_id="rel-call-priya",
            entity_ids_csv="ent-priya,ent-arjun,ent-kavita,ent-horizon,ent-evt-call",
        ),
        dict(
            id="ev-invoice",
            title="Consulting invoice HZN-118",
            body="Synthetic invoice from Horizon Trade Services billed in part to Harbor Imports and Inland Freight.",
            source_ref="SYN-INV-HZN118",
            recorded_at="2025-03-30T12:00:00",
            case_id=3,
            relationship_id="rel-inv-horizon",
            entity_ids_csv="ent-horizon,ent-harbor-imports,ent-inland-freight,ent-txn-horizon",
        ),
        dict(
            id="ev-priya-advise",
            title="Engagement letter — Priya Nair",
            body="Synthetic engagement letter stating Priya Nair advises Horizon Trade Services.",
            source_ref="SYN-ENG-PRIYA",
            recorded_at="2024-11-20T09:00:00",
            case_id=3,
            relationship_id="rel-priya-horizon",
            entity_ids_csv="ent-priya,ent-horizon",
        ),
        dict(
            id="ev-integrity-drill",
            title="Integrity drill record (synthetic)",
            body="This record is stored with a deliberately incorrect integrity hash so investigators can demonstrate mismatch handling.",
            source_ref="SYN-DRILL-001",
            recorded_at="2025-04-05T08:00:00",
            case_id=3,
            relationship_id=None,
            entity_ids_csv="ent-horizon",
            drill=True,
        ),
    ]

    for spec in evidence_specs:
        drill = spec.pop("drill", False)
        row = Evidence(**spec, integrity_hash="pending", is_integrity_drill=1 if drill else 0)
        if drill:
            row.integrity_hash = "0" * 64
        else:
            row.integrity_hash = compute_hash(row)
        db.add(row)

    db.add(
        AuditLog(
            username="system",
            action="seed",
            detail="Loaded SYNTHETIC INVESTIGATION DATA (harbor, inland, bridge).",
        )
    )
    db.commit()
    seed_classroom_datasets(db)


def _e(id, name, entity_type, community, summary, location_label, case_id):
    return Entity(
        id=id,
        name=name,
        entity_type=entity_type,
        community=community,
        summary=summary,
        location_label=location_label,
        case_id=case_id,
        attributes_json=json.dumps({"dataset": "SYNTHETIC INVESTIGATION DATA"}),
    )


def _r(id, source, target, rel_type, description, occurred_on, case_id, weight=1):
    return Relationship(
        id=id,
        source_id=source,
        target_id=target,
        rel_type=rel_type,
        description=description,
        occurred_on=occurred_on,
        case_id=case_id,
        weight=weight,
    )
