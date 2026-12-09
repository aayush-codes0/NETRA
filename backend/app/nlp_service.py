from __future__ import annotations

import difflib
import re
import time
from dataclasses import dataclass, asdict
from typing import Any


EXTRACTION_METHOD = "rule-based-ner"

ABBREVIATIONS = (
    "Dr", "Prof", "Mr", "Mrs", "Ms", "Sr", "Jr", "Pvt", "Ltd", "Inc",
    "Co", "No", "Ref", "Dept", "St", "Rd", "Fig", "Est", "Approx",
)

ORG_SUFFIXES = (
    r"Pvt\.?\s+Ltd\.?", r"Private\s+Limited", r"LLP", r"Ltd\.?", r"Limited",
    r"Inc\.?", r"Corp\.?", r"Corporation", r"Labs?", r"Laboratories",
    r"Instruments", r"Logistics", r"Services", r"Systems", r"Technologies",
    r"Microelectronics", r"Micro-Electronics", r"Enterprises", r"Associates",
    r"Department", r"Dept\.?", r"Stores", r"Institute", r"University",
    r"Hub", r"Warehousing", r"Supply\s+Co\.?", r"Freight\s+Co\.?",
)

LOC_KEYWORDS = (
    r"Lab", r"Laboratory", r"Block\s+[A-Z0-9]+", r"Building\s+[A-Z0-9]*",
    r"Room\s+[A-Z0-9-]+", r"Warehouse", r"Bay\s+\d+", r"Yard", r"Port",
    r"Campus", r"Office", r"Floor\s+\d+", r"Wing", r"Godown", r"Depot",
    r"Storehouse", r"Annex", r"Facility", r"Center", r"Centre", r"ICD",
    r"Mumbai", r"Navi\s+Mumbai", r"Delhi", r"New\s+Delhi", r"Pune",
    r"Bengaluru", r"Bangalore", r"Hyderabad", r"Chennai", r"Bhopal",
    r"Ghaziabad", r"Okhla", r"Andheri", r"Bandra",
)

KNOWN_EQUIPMENT = (
    r"Digital\s+Oscilloscope", r"Oscilloscope", r"Thermal\s+Camera",
    r"Spectrum\s+Analyzer", r"Signal\s+Generator", r"Logic\s+Analyzer",
    r"Server\s+Rack", r"GPU\s+Workstation", r"Workstation", r"LiDAR\s+Sensor",
    r"Drone\s+Kit", r"3D\s+Printer", r"Calibration\s+Unit", r"Multimeter",
    r"Microscope", r"Network\s+Switch", r"Storage\s+Array", r"Power\s+Supply",
    r"Laser\s+Interferometer", r"Robotics\s+Arm", r"Controller\s+Board",
)

PERSON_TITLES = r"(?:Dr|Prof|Mr|Ms|Mrs|Shri|Smt)\.?"
PERSON_STOPWORDS = {
    "The", "This", "That", "These", "Those", "Report", "Case", "Summary",
    "Date", "Location", "Organization", "Equipment", "Asset", "Invoice",
    "Delivery", "Record", "Missing", "Verified", "Synthetic", "Internal",
    "Audit", "Campus", "Central", "Stores", "Physics", "Robotics",
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    "January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December",
}

MONTH_NAMES = (
    "January|February|March|April|May|June|July|August|September|October|November|December|"
    "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec"
)


@dataclass
class ExtractedMention:
    text: str
    normalized_text: str
    category: str
    source_snippet: str
    extraction_method: str = EXTRACTION_METHOD
    is_duplicate: bool = False
    occurrence_count: int = 1


def preprocess_text(raw_text: str) -> dict[str, Any]:
    """Normalize whitespace, unicode punctuation, and segment into sentences."""
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\u2013", "-").replace("\u2014", "-").replace("\u2018", "'").replace("\u2019", "'")
    text = text.replace("\u201c", '"').replace("\u201d", '"')
    # Collapse multiple spaces/tabs while keeping line breaks meaningful
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    cleaned = "\n".join(line for line in lines if line)

    # Protect common abbreviations before sentence splitting
    protected = cleaned
    for abbr in ABBREVIATIONS:
        protected = re.sub(rf"\b{abbr}\.", f"{abbr}<DOT>", protected)

    raw_sentences = re.split(r"(?<=[.!?])\s+|\n+", protected)
    sentences = [s.replace("<DOT>", ".").strip() for s in raw_sentences if s.strip()]
    words = re.findall(r"\b\w+\b", cleaned)

    return {
        "cleaned_text": cleaned,
        "sentences": sentences,
        "char_count": len(cleaned),
        "word_count": len(words),
        "sentence_count": len(sentences),
    }


def _canonical_key(text: str, category: str) -> str:
    key = re.sub(r"\s+", " ", text.strip()).strip(".,;:")
    if category == "organization":
        key = re.sub(r"\bPvt\.?\s*Ltd\.?\b", "Pvt Ltd", key, flags=re.I)
        key = re.sub(r"\bMicro-Electronics\b", "Microelectronics", key, flags=re.I)
    return key


def _is_similar(a: str, b: str) -> bool:
    al, bl = a.lower(), b.lower()
    if al == bl:
        return True
    if al in bl or bl in al:
        if min(len(al), len(bl)) >= 5:
            return True
    return difflib.SequenceMatcher(None, al, bl).ratio() >= 0.88


def extract_entities(raw_text: str) -> dict[str, Any]:
    """Run transparent rule-based NER pipeline with deduplication and timing."""
    t0 = time.perf_counter()
    prep = preprocess_text(raw_text)
    sentences = prep["sentences"]

    raw_mentions: list[tuple[str, str, str]] = []  # (text, category, snippet)

    org_pattern = re.compile(
        rf"\b([A-Z][A-Za-z0-9&'-]*(?:\s+(?:of|and|for|&|[A-Z][A-Za-z0-9&'-]*)){{0,5}}\s+(?:{'|'.join(ORG_SUFFIXES)}))(?=\b|[.,;:\s]|$)"
    )
    loc_pattern = re.compile(
        rf"\b((?:[A-Z][A-Za-z0-9-]*\s+){{0,3}}(?:{'|'.join(LOC_KEYWORDS)})(?:\s+[A-Z0-9][A-Za-z0-9-]*)?)\b"
    )
    equip_pattern = re.compile(
        rf"\b({'|'.join(KNOWN_EQUIPMENT)})\b",
        flags=re.I,
    )
    id_pattern = re.compile(
        r"\b((?:EQP|INV|PO|DEL|CASE|SN|ASSET|REC|HZN|NCR|HARBOR)-[A-Z0-9-]+)\b"
    )
    date_patterns = [
        re.compile(r"\b(\d{4}-\d{2}-\d{2})\b"),
        re.compile(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b"),
        re.compile(rf"\b(\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{MONTH_NAMES})\s+\d{{4}})\b", flags=re.I),
        re.compile(rf"\b((?:{MONTH_NAMES})\s+\d{{1,2}},?\s+\d{{4}})\b", flags=re.I),
    ]
    titled_person_pattern = re.compile(
        rf"\b({PERSON_TITLES}\s+[A-Z][a-z]+(?:\s+[A-Z][a-z']+){{1,2}})\b"
    )
    plain_person_pattern = re.compile(
        r"\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z']{2,}){1,2})\b"
    )

    for sent in sentences:
        matched_spans: list[str] = []

        # 1. Identifiers
        for m in id_pattern.finditer(sent):
            val = m.group(1).strip()
            raw_mentions.append((val, "identifier", sent))
            matched_spans.append(val)

        # 2. Dates
        for dp in date_patterns:
            for m in dp.finditer(sent):
                val = m.group(1).strip()
                raw_mentions.append((val, "date", sent))
                matched_spans.append(val)

        # 3. Equipment
        for m in equip_pattern.finditer(sent):
            val = re.sub(r"\s+", " ", m.group(1)).strip(".,;:")
            raw_mentions.append((val, "equipment", sent))
            matched_spans.append(val)

        # 4. Organizations
        for m in org_pattern.finditer(sent):
            val = re.sub(r"\s+", " ", m.group(1)).strip(".,;:")
            # Trim leading sentence words like "At " or "From "
            val = re.sub(r"^(?:At|From|To|By|In|For|With|The)\s+", "", val)
            if len(val) > 3:
                raw_mentions.append((val, "organization", sent))
                matched_spans.append(val)

        # 5. Locations
        for m in loc_pattern.finditer(sent):
            val = re.sub(r"\s+", " ", m.group(1)).strip(".,;:")
            val = re.sub(r"^(?:At|From|To|By|In|Near|Inside|The)\s+", "", val)
            if len(val) > 2 and not any(val in s and val != s for s in matched_spans):
                raw_mentions.append((val, "location", sent))
                matched_spans.append(val)

        # 6. Persons (titled first, then contextual/multi-word)
        for m in titled_person_pattern.finditer(sent):
            val = re.sub(r"\s+", " ", m.group(1)).strip(".,;:")
            raw_mentions.append((val, "person", sent))
            matched_spans.append(val)

        for m in plain_person_pattern.finditer(sent):
            val = re.sub(r"\s+", " ", m.group(1)).strip(".,;:")
            parts = val.split()
            if any(p in PERSON_STOPWORDS for p in parts):
                continue
            if any(val in s or s in val for s in matched_spans):
                continue
            # Avoid matching orgs/locations that slipped through
            if re.search(rf"\b({'|'.join(ORG_SUFFIXES + LOC_KEYWORDS)})\b", val, flags=re.I):
                continue
            raw_mentions.append((val, "person", sent))
            matched_spans.append(val)

    # Deduplicate and track canonical entities
    canonical_groups: list[ExtractedMention] = []
    for text, category, snippet in raw_mentions:
        norm = _canonical_key(text, category)
        existing = None
        for item in canonical_groups:
            if item.category == category and _is_similar(item.normalized_text, norm):
                existing = item
                break
        if existing:
            existing.occurrence_count += 1
            if norm.lower() != existing.normalized_text.lower():
                existing.is_duplicate = True
        else:
            canonical_groups.append(
                ExtractedMention(
                    text=text,
                    normalized_text=norm,
                    category=category,
                    source_snippet=snippet,
                    extraction_method=EXTRACTION_METHOD,
                    is_duplicate=False,
                    occurrence_count=1,
                )
            )

    # Co-occurrence relationship inference within sentences
    relationships: list[dict[str, str]] = []
    seen_pairs: set[tuple[str, str, str]] = set()
    for sent in sentences:
        in_sent = [
            m for m in canonical_groups
            if m.text.lower() in sent.lower() or m.normalized_text.lower() in sent.lower()
        ]
        if len(in_sent) < 2:
            continue
        rel_type = _infer_rel_type(sent)
        anchor = in_sent[0]
        for other in in_sent[1:]:
            if anchor.normalized_text == other.normalized_text:
                continue
            pair = (anchor.normalized_text, other.normalized_text, rel_type)
            if pair not in seen_pairs:
                seen_pairs.add(pair)
                relationships.append(
                    {
                        "source": anchor.normalized_text,
                        "target": other.normalized_text,
                        "rel_type": rel_type,
                        "evidence_sentence": sent,
                    }
                )

    elapsed_ms = max(1, int((time.perf_counter() - t0) * 1000))
    category_counts: dict[str, int] = {}
    for m in canonical_groups:
        category_counts[m.category] = category_counts.get(m.category, 0) + 1

    return {
        "extraction_method": EXTRACTION_METHOD,
        "confidence_note": "Rule-based & pattern-driven extraction (no fabricated confidence scores).",
        "processing_time_ms": elapsed_ms,
        "preprocessing": {
            "char_count": prep["char_count"],
            "word_count": prep["word_count"],
            "sentence_count": prep["sentence_count"],
            "cleaned_preview": prep["cleaned_text"][:600],
        },
        "entities": [asdict(m) for m in canonical_groups],
        "relationships": relationships,
        "category_counts": category_counts,
        "pipeline_stages": [
            "1. Text Normalization & Unicode Cleanup",
            "2. Abbreviation-Aware Sentence Segmentation",
            "3. Rule-Based & Lexicon Named Entity Recognition",
            "4. Fuzzy & Suffix-Aware Duplicate Consolidation",
            "5. Sentence Co-occurrence Relationship Inference",
        ],
    }


def _infer_rel_type(sentence: str) -> str:
    s = sentence.lower()
    if any(w in s for w in ("missing", "unaccounted", "lost", "discrepancy")):
        return "REPORTED_MISSING"
    if any(w in s for w in ("supplied", "vendor", "supplier", "invoice", "billed")):
        return "SUPPLIED_BY"
    if any(w in s for w in ("delivered", "dispatch", "shipped", "manifest")):
        return "DELIVERED_TO"
    if any(w in s for w in ("located", "stored", "bay", "warehouse", "block", "room")):
        return "LOCATED_AT"
    if any(w in s for w in ("assigned", "works at", "technician", "coordinator", "lead")):
        return "ASSIGNED_TO"
    return "ASSOCIATED_WITH"


# Synthetic evaluation dataset with manually defined expected extraction results
EVALUATION_DATASET: list[dict[str, Any]] = [
    {
        "id": "eval-1",
        "title": "Physics Lab Missing Equipment Memo (Synthetic)",
        "text": (
            "On 2026-02-14, Dr. Meenakshi Verma reported a missing Digital Oscilloscope EQP-4012 "
            "from Block C Robotics Lab. The unit was supplied by Apex Scientific Instruments Pvt Ltd."
        ),
        "expected": [
            ("2026-02-14", "date"),
            ("Dr. Meenakshi Verma", "person"),
            ("Digital Oscilloscope", "equipment"),
            ("EQP-4012", "identifier"),
            ("Block C Robotics Lab", "location"),
            ("Apex Scientific Instruments Pvt Ltd", "organization"),
        ],
    },
    {
        "id": "eval-2",
        "title": "Inventory Audit Discrepancy Note (Synthetic)",
        "text": (
            "Audit record REC-881 dated 18 Mar 2026 notes that Karanveer Singh verified two "
            "Thermal Camera units at Warehouse Bay 4 for Vertex Microelectronics Pvt Ltd."
        ),
        "expected": [
            ("REC-881", "identifier"),
            ("18 Mar 2026", "date"),
            ("Karanveer Singh", "person"),
            ("Thermal Camera", "equipment"),
            ("Warehouse Bay 4", "location"),
            ("Vertex Microelectronics Pvt Ltd", "organization"),
        ],
    },
    {
        "id": "eval-3",
        "title": "Calibration Transfer Log (Synthetic)",
        "text": (
            "Prof. Rajesh Kulkarni transferred Spectrum Analyzer ASSET-109 to Horizon Calibration Labs "
            "in Pune on 2026-03-05."
        ),
        "expected": [
            ("Prof. Rajesh Kulkarni", "person"),
            ("Spectrum Analyzer", "equipment"),
            ("ASSET-109", "identifier"),
            ("Horizon Calibration Labs", "organization"),
            ("Pune", "location"),
            ("2026-03-05", "date"),
        ],
    },
]


def evaluate_nlp_pipeline() -> dict[str, Any]:
    """Run real evaluation against EVALUATION_DATASET and compute Precision, Recall, F1."""
    total_tp = 0
    total_fp = 0
    total_fn = 0
    total_time_ms = 0
    per_category: dict[str, dict[str, int]] = {}
    sample_results = []

    for item in EVALUATION_DATASET:
        res = extract_entities(item["text"])
        total_time_ms += res["processing_time_ms"]

        predicted = {(e["normalized_text"].lower(), e["category"]) for e in res["entities"]}
        expected = {(t.lower(), c) for t, c in item["expected"]}

        tp_set = predicted & expected
        fp_set = predicted - expected
        fn_set = expected - predicted

        tp, fp, fn = len(tp_set), len(fp_set), len(fn_set)
        total_tp += tp
        total_fp += fp
        total_fn += fn

        for _, cat in expected:
            per_category.setdefault(cat, {"tp": 0, "fp": 0, "fn": 0})
        for _, cat in predicted:
            per_category.setdefault(cat, {"tp": 0, "fp": 0, "fn": 0})
        for _, cat in tp_set:
            per_category[cat]["tp"] += 1
        for _, cat in fp_set:
            per_category[cat]["fp"] += 1
        for _, cat in fn_set:
            per_category[cat]["fn"] += 1

        p = tp / (tp + fp) if (tp + fp) else 0.0
        r = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * p * r / (p + r) if (p + r) else 0.0

        sample_results.append({
            "id": item["id"],
            "title": item["title"],
            "expected_count": len(expected),
            "predicted_count": len(predicted),
            "true_positives": tp,
            "false_positives": fp,
            "false_negatives": fn,
            "precision": round(p, 4),
            "recall": round(r, 4),
            "f1_score": round(f1, 4),
            "processing_time_ms": res["processing_time_ms"],
        })

    precision = total_tp / (total_tp + total_fp) if (total_tp + total_fp) else 0.0
    recall = total_tp / (total_tp + total_fn) if (total_tp + total_fn) else 0.0
    f1_score = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0

    cat_metrics = {}
    for cat, counts in sorted(per_category.items()):
        cp = counts["tp"] / (counts["tp"] + counts["fp"]) if (counts["tp"] + counts["fp"]) else 0.0
        cr = counts["tp"] / (counts["tp"] + counts["fn"]) if (counts["tp"] + counts["fn"]) else 0.0
        cf1 = 2 * cp * cr / (cp + cr) if (cp + cr) else 0.0
        cat_metrics[cat] = {
            **counts,
            "precision": round(cp, 4),
            "recall": round(cr, 4),
            "f1_score": round(cf1, 4),
        }

    return {
        "dataset_name": "NETRA Synthetic Academic NER Benchmark (3 documents)",
        "extraction_method": EXTRACTION_METHOD,
        "total_documents": len(EVALUATION_DATASET),
        "total_expected": total_tp + total_fn,
        "total_predicted": total_tp + total_fp,
        "true_positives": total_tp,
        "false_positives": total_fp,
        "false_negatives": total_fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1_score, 4),
        "avg_processing_time_ms": round(total_time_ms / len(EVALUATION_DATASET), 2),
        "per_category": cat_metrics,
        "samples": sample_results,
    }
