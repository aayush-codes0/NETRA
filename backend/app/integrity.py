import hashlib
import json

from app.models import Evidence


def canonical_payload(evidence: Evidence) -> str:
    payload = {
        "id": evidence.id,
        "title": evidence.title,
        "body": evidence.body,
        "source_ref": evidence.source_ref,
        "recorded_at": evidence.recorded_at,
        "relationship_id": evidence.relationship_id or "",
        "entity_ids_csv": evidence.entity_ids_csv,
        "case_id": evidence.case_id or 0,
    }
    return json.dumps(payload, sort_keys=True, separators=(",", ":"))


def compute_hash(evidence: Evidence) -> str:
    return hashlib.sha256(canonical_payload(evidence).encode("utf-8")).hexdigest()


def verify_evidence(evidence: Evidence) -> dict:
    current = compute_hash(evidence)
    match = hmac_safe(current, evidence.integrity_hash)
    return {
        "id": evidence.id,
        "verified": match,
        "stored_hash": evidence.integrity_hash,
        "computed_hash": current,
        "is_integrity_drill": bool(evidence.is_integrity_drill),
        "status_label": "Integrity verified" if match else "Integrity mismatch",
    }


def hmac_safe(a: str, b: str) -> bool:
    import hmac

    return hmac.compare_digest(a, b)
