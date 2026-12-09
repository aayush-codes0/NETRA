from __future__ import annotations

import csv
import io
import json
from pathlib import Path
from typing import Tuple

from docx import Document as DocxDocument
from pypdf import PdfReader

SUPPORTED_TYPES = {"txt", "pdf", "csv", "docx", "json", "text"}
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB


def detect_file_type(filename: str) -> str:
    ext = Path(filename).suffix.lower().lstrip(".")
    return ext


def extract_text_from_bytes(filename: str, raw_bytes: bytes) -> Tuple[str, str]:
    """Validate and extract text from supported file formats. Returns (file_type, extracted_text)."""
    file_type = detect_file_type(filename)
    if file_type not in {"txt", "pdf", "csv", "docx", "json"}:
        raise ValueError(
            f"Unsupported file format '.{file_type or 'unknown'}'. Supported formats: TXT, PDF, CSV, DOCX, JSON."
        )
    if not raw_bytes or len(raw_bytes) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(raw_bytes) > MAX_FILE_BYTES:
        raise ValueError("File exceeds maximum allowed size of 5 MB.")

    if file_type == "txt":
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1")
        if not text.strip():
            raise ValueError("TXT file contains no readable text.")
        return file_type, text.strip()

    if file_type == "pdf":
        try:
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages_text = []
            for page in reader.pages:
                extracted = page.extract_text() or ""
                if extracted.strip():
                    pages_text.append(extracted.strip())
            text = "\n\n".join(pages_text).strip()
        except Exception as exc:
            raise ValueError(f"Failed to parse PDF file: {exc}") from exc
        if not text:
            raise ValueError(
                "PDF contains no selectable text (scanned image-only PDFs are not supported without OCR)."
            )
        return file_type, text

    if file_type == "csv":
        try:
            decoded = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            decoded = raw_bytes.decode("latin-1")
        reader = csv.DictReader(io.StringIO(decoded))
        lines = []
        if reader.fieldnames:
            for idx, row in enumerate(reader, start=1):
                parts = [f"{k}: {v}" for k, v in row.items() if k and v is not None and str(v).strip()]
                if parts:
                    lines.append(f"Record {idx}. " + ". ".join(parts) + ".")
        else:
            raw_reader = csv.reader(io.StringIO(decoded))
            for row in raw_reader:
                if any(cell.strip() for cell in row):
                    lines.append(", ".join(cell.strip() for cell in row if cell.strip()))
        text = "\n".join(lines).strip()
        if not text:
            raise ValueError("CSV file contains no readable rows.")
        return file_type, text

    if file_type == "docx":
        try:
            doc = DocxDocument(io.BytesIO(raw_bytes))
            paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if cells:
                        paragraphs.append(" | ".join(cells))
            text = "\n".join(paragraphs).strip()
        except Exception as exc:
            raise ValueError(f"Failed to parse DOCX file: {exc}") from exc
        if not text:
            raise ValueError("DOCX file contains no readable text.")
        return file_type, text

    if file_type == "json":
        try:
            parsed = json.loads(raw_bytes.decode("utf-8"))
        except Exception as exc:
            raise ValueError(f"Invalid JSON file: {exc}") from exc
        text = _flatten_json_to_text(parsed).strip()
        if not text:
            raise ValueError("JSON file contains no extractable text fields.")
        return file_type, text

    raise ValueError(f"Unsupported file format: {file_type}")


def _flatten_json_to_text(obj: object, prefix: str = "") -> str:
    lines: list[str] = []
    if isinstance(obj, dict):
        parts = []
        for k, v in obj.items():
            if isinstance(v, (dict, list)):
                nested = _flatten_json_to_text(v, k)
                if nested:
                    lines.append(nested)
            elif v is not None and str(v).strip():
                parts.append(f"{k}: {v}")
        if parts:
            header = f"{prefix}: " if prefix else ""
            lines.insert(0, header + ". ".join(parts) + ".")
    elif isinstance(obj, list):
        for idx, item in enumerate(obj, start=1):
            item_text = _flatten_json_to_text(item, f"Entry {idx}")
            if item_text:
                lines.append(item_text)
    elif obj is not None and str(obj).strip():
        lines.append(str(obj).strip())
    return "\n".join(lines)
