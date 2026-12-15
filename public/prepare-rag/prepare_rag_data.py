#!/usr/bin/env python3
"""Scan ./files/ and rebuild the RAG knowledge base under agents/_data/.

Supported sources: .pdf, .md, .txt, .docx.
PDF pages keep their original numbers. Other formats are split into logical
pages of TEXT_CHUNK_SIZE characters. Same-name .json files are optional
PageIndex sidecars and are never indexed as documents.
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

FILES_DIR = Path(__file__).parent / "files"
PROJECT_ROOT = Path(__file__).parent.parent.parent
RAG_OUT_DIR = PROJECT_ROOT / "agents" / "_data"

SUPPORTED_EXTS = {".pdf", ".md", ".txt", ".docx"}
TEXT_CHUNK_SIZE = 3500


def _fail(message: str) -> None:
    print(message, file=sys.stderr)
    sys.exit(1)


def sanitize_doc_id(name: str) -> str:
    s = re.sub(r"[\s.]+", "_", name.strip())
    s = re.sub(r"[^\w\-]", "", s).strip("_")
    return s or "doc"


def discover_documents() -> list[Path]:
    if not FILES_DIR.exists():
        _fail(f"Directory does not exist: {FILES_DIR}")
    files = [
        p for p in FILES_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    ]
    return sorted(files, key=lambda p: p.name.lower())


def choose_sidecar(path: Path) -> Path | None:
    specific = path.with_name(path.name + ".json")
    if specific.exists():
        return specific
    legacy = path.with_suffix(".json")
    return legacy if legacy.exists() else None


def assign_doc_ids(paths: list[Path]) -> list[tuple[Path, str]]:
    used: set[str] = set()
    assigned: list[tuple[Path, str]] = []
    for path in paths:
        base = sanitize_doc_id(path.stem)
        candidate = base
        if candidate.lower() in used:
            candidate = f"{base}_{path.suffix.lower().lstrip('.')}"
        counter = 2
        while candidate.lower() in used:
            candidate = f"{base}_{counter}"
            counter += 1
        used.add(candidate.lower())
        assigned.append((path, candidate))
    return assigned


def get_reader(ext: str, readers: dict[str, Any]) -> Any:
    if ext in readers:
        return readers[ext]
    if ext == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError:
            try:
                from PyPDF2 import PdfReader
            except ImportError:
                _fail("Missing PDF dependency. Run: python -m pip install -r requirements.txt")
    elif ext == ".docx":
        try:
            from docx import Document
        except ImportError:
            _fail("Missing DOCX dependency. Run: python -m pip install -r requirements.txt")
        readers[ext] = Document
        return Document
    else:
        return None
    readers[ext] = PdfReader
    return PdfReader


def chunk_text(text: str, size: int = TEXT_CHUNK_SIZE) -> dict[int, str]:
    normalized = text.replace("\r\n", "\n").strip()
    pages: dict[int, str] = {}
    for index, start in enumerate(range(0, len(normalized), size), start=1):
        chunk = normalized[start:start + size].strip()
        if chunk:
            pages[index] = chunk
    return pages


def extract_pages(path: Path, ext: str, readers: dict[str, Any]) -> dict[int, str]:
    if ext == ".pdf":
        reader = get_reader(ext, readers)
        pages: dict[int, str] = {}
        for i, page in enumerate(reader(str(path)).pages, start=1):
            try:
                text = (page.extract_text() or "").strip()
            except Exception as exc:
                print(f"    ⚠️  Page {i} extraction failed: {exc}", file=sys.stderr)
                text = ""
            if text:
                pages[i] = text
        return pages

    if ext == ".docx":
        Document = get_reader(ext, readers)
        doc = Document(str(path))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [cell.text.strip() for cell in row.cells]
                if any(cells):
                    parts.append(" | ".join(cells))
        text = "\n".join(parts)
    else:
        text = path.read_text(encoding="utf-8", errors="replace")
    return chunk_text(text)


def read_sidecar(sidecar: Path | None) -> dict:
    if not sidecar:
        return {}
    try:
        with open(sidecar, "r", encoding="utf-8") as f:
            data = json.load(f)
        print(f"     Index: {sidecar.name}  root: «{data.get('title', 'Untitled')}»")
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError) as exc:
        print(f"     ⚠️  Invalid sidecar {sidecar.name}: {exc}", file=sys.stderr)
        return {}


def write_document(path: Path, doc_id: str, source_type: str, readers: dict[str, Any]) -> dict | None:
    print(f"\n  📄 {path.name}  →  doc_id: {doc_id}")
    pages = extract_pages(path, f".{source_type}", readers)
    if not pages:
        print("     ⚠️  No extractable text, skipping")
        return None

    page_count = max(pages)
    print(f"     {source_type.upper()} source, {len(pages)} text page(s), last page number {page_count}")

    index_data = read_sidecar(choose_sidecar(path))
    doc_name = index_data.get("title") or path.stem
    doc_dir = RAG_OUT_DIR / doc_id
    pages_dir = doc_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)

    meta_payload = {
        "doc_name": doc_name,
        "doc_description": index_data.get("summary", ""),
        "type": source_type,
        "page_count": page_count,
        "source_file": path.name,
        "status": "completed",
        "created": datetime.now(timezone.utc).isoformat(),
    }
    meta_text = json.dumps(meta_payload, ensure_ascii=False, indent=2)
    (doc_dir / "meta.json").write_text(meta_text, encoding="utf-8")
    meta_bytes = len(meta_text.encode("utf-8"))

    structure_bytes = 0
    has_structure = bool(index_data)
    if has_structure:
        structure_text = json.dumps(index_data, ensure_ascii=False, indent=2)
        (doc_dir / "structure.json").write_text(structure_text, encoding="utf-8")
        structure_bytes = len(structure_text.encode("utf-8"))

    page_bytes = 0
    for page_num, text in pages.items():
        (pages_dir / f"{page_num}.txt").write_text(text, encoding="utf-8")
        page_bytes += len(text.encode("utf-8"))

    total_bytes = meta_bytes + structure_bytes + page_bytes
    print(
        f"     Written: 1 meta + {'1' if has_structure else '0'} structure + "
        f"{len(pages)} pages  ({total_bytes / 1024:.1f} KB)"
    )
    return {
        "docId": doc_id,
        "meta": meta_payload,
        "hasStructure": has_structure,
        "pages": len(pages),
        "metaBytes": meta_bytes,
        "structureBytes": structure_bytes,
        "pageBytes": page_bytes,
        "totalBytes": total_bytes,
    }


def main() -> None:
    print("=" * 60)
    print("  RAG Data Generator  —  Multi-format")
    print("=" * 60)

    files = discover_documents()
    if not files:
        print(f"⚠️  No supported files found in {FILES_DIR} ({', '.join(sorted(SUPPORTED_EXTS))})")
        sys.exit(0)

    print(f"\n📁 Scanning directory: {FILES_DIR}")
    print(f"   Found {len(files)} supported file(s):")
    for path in files:
        marker = "  ✦" if choose_sidecar(path) else "  ·"
        print(f"{marker} {path.name}" + (" [has index]" if choose_sidecar(path) else ""))

    if RAG_OUT_DIR.exists():
        print(f"\n🗑️  Clearing old directory: {RAG_OUT_DIR}")
        shutil.rmtree(RAG_OUT_DIR)
    RAG_OUT_DIR.mkdir(parents=True, exist_ok=True)

    print("\n── Writing document content " + "─" * 33)
    readers: dict[str, Any] = {}
    index_entries: list[dict] = []
    for path, doc_id in assign_doc_ids(files):
        entry = write_document(path, doc_id, path.suffix.lower().lstrip("."), readers)
        if entry:
            index_entries.append(entry)

    total_bytes = sum(e["totalBytes"] for e in index_entries)
    index_payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "documents": index_entries,
    }
    index_path = RAG_OUT_DIR / "index.json"
    index_path.write_text(json.dumps(index_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\n── Summary " + "─" * 48)
    print(f"   Documents:    {len(index_entries)}")
    print(f"   Total size:   {total_bytes / 1024:.1f} KB  ({total_bytes / 1024 / 1024:.2f} MB)")
    print(f"   Output dir:   {RAG_OUT_DIR.relative_to(PROJECT_ROOT)}")
    print(f"   Manifest:     {index_path.relative_to(PROJECT_ROOT)}")
    print("\n" + "=" * 60)
    print("  ✅ RAG data generation complete!")
    print("=" * 60)
    for entry in index_entries:
        print(f"   doc_id: {entry['docId']}")
    print()


if __name__ == "__main__":
    main()
