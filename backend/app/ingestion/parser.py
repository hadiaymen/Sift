"""Format-agnostic parsing for CSV, JSON, TXT/MD, and PDF market & filing documents."""

import csv
import hashlib
import io
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from pypdf import PdfReader


@dataclass
class ParsedPassage:
    passage_index: int
    page_number: Optional[int]
    section_label: str
    content: str
    content_hash: str


@dataclass
class ParsedMarketRow:
    company_code: str
    trade_date: str
    close_price: float
    open_price: Optional[float] = None
    high_price: Optional[float] = None
    low_price: Optional[float] = None
    volume: Optional[float] = None
    benchmark_close: Optional[float] = None
    sector: Optional[str] = None


@dataclass
class ParsedFeedRow:
    company_code: Optional[str]
    headline: str
    content: str
    source_identifier: str
    timestamp: str
    category: str = "market_news"


@dataclass
class ParsedDatasetBundle:
    companies: Dict[str, Dict[str, str]] = field(default_factory=dict)
    market_rows: List[ParsedMarketRow] = field(default_factory=list)
    feed_rows: List[ParsedFeedRow] = field(default_factory=list)
    documents: List[Dict[str, Any]] = field(default_factory=list)


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def chunk_text_into_passages(text: str, page_number: Optional[int] = None, max_chars: int = 900) -> List[ParsedPassage]:
    """Split document text into clean, deterministic passages for citation resolution."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    passages: List[ParsedPassage] = []
    idx = 0
    for para in paragraphs:
        if len(para) <= max_chars:
            passages.append(
                ParsedPassage(
                    passage_index=idx,
                    page_number=page_number,
                    section_label=f"Page {page_number}" if page_number else f"Section {idx + 1}",
                    content=para,
                    content_hash=sha256_text(para),
                )
            )
            idx += 1
        else:
            sentences = re.split(r"(?<=[.!?])\s+", para)
            buf = ""
            for sent in sentences:
                if len(buf) + len(sent) + 1 > max_chars and buf:
                    passages.append(
                        ParsedPassage(
                            passage_index=idx,
                            page_number=page_number,
                            section_label=f"Page {page_number}" if page_number else f"Section {idx + 1}",
                            content=buf.strip(),
                            content_hash=sha256_text(buf.strip()),
                        )
                    )
                    idx += 1
                    buf = sent
                else:
                    buf = f"{buf} {sent}".strip()
            if buf:
                passages.append(
                    ParsedPassage(
                        passage_index=idx,
                        page_number=page_number,
                        section_label=f"Page {page_number}" if page_number else f"Section {idx + 1}",
                        content=buf.strip(),
                        content_hash=sha256_text(buf.strip()),
                    )
                )
                idx += 1
    return passages


def _safe_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        num = float(str(val).replace(",", "").strip())
        return num if num == num else None  # NaN check
    except (ValueError, TypeError):
        return None


def _pick(row: Dict[str, Any], *keys: str) -> Optional[str]:
    lower_map = {str(k).strip().lower(): v for k, v in row.items()}
    for key in keys:
        if key in lower_map and lower_map[key] not in (None, ""):
            return str(lower_map[key]).strip()
    return None


def parse_csv_bytes(raw_bytes: bytes, filename: str) -> ParsedDatasetBundle:
    """Parse CSV files containing market prices, company metadata, or feed items."""
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    bundle = ParsedDatasetBundle()

    for row in reader:
        code = _pick(row, "company_code", "company_id", "code", "ticker", "symbol", "entity_id")
        date_val = _pick(row, "trade_date", "date", "timestamp", "dt")
        close_val = _safe_float(_pick(row, "close_price", "close", "adj_close", "price"))

        if code and date_val and close_val is not None:
            sector = _pick(row, "sector", "industry") or "UNCLASSIFIED"
            bundle.companies.setdefault(
                code,
                {
                    "code": code,
                    "sector": sector,
                    "market_cap_bucket": _pick(row, "market_cap_bucket", "cap_bucket") or "UNKNOWN",
                    "description": _pick(row, "description") or f"Anonymised entity {code}",
                },
            )
            bundle.market_rows.append(
                ParsedMarketRow(
                    company_code=code,
                    trade_date=date_val[:10],
                    close_price=close_val,
                    open_price=_safe_float(_pick(row, "open_price", "open")),
                    high_price=_safe_float(_pick(row, "high_price", "high")),
                    low_price=_safe_float(_pick(row, "low_price", "low")),
                    volume=_safe_float(_pick(row, "volume", "vol")),
                    benchmark_close=_safe_float(_pick(row, "benchmark_close", "benchmark", "index_close")),
                    sector=sector,
                )
            )
            continue

        # Feed / news CSV row
        headline = _pick(row, "headline", "title", "subject")
        content = _pick(row, "content", "body", "text", "summary")
        if headline and content:
            if code:
                bundle.companies.setdefault(
                    code,
                    {"code": code, "sector": _pick(row, "sector") or "UNCLASSIFIED", "market_cap_bucket": "UNKNOWN", "description": f"Anonymised entity {code}"},
                )
            bundle.feed_rows.append(
                ParsedFeedRow(
                    company_code=code,
                    headline=headline,
                    content=content,
                    source_identifier=_pick(row, "source_identifier", "source", "publisher") or filename,
                    timestamp=date_val or "1970-01-01T00:00:00Z",
                    category=_pick(row, "category", "event_type") or "market_news",
                )
            )
            continue

        # Company directory CSV row
        if code:
            bundle.companies[code] = {
                "code": code,
                "sector": _pick(row, "sector", "industry") or "UNCLASSIFIED",
                "market_cap_bucket": _pick(row, "market_cap_bucket", "cap_bucket") or "UNKNOWN",
                "description": _pick(row, "description", "profile") or f"Anonymised entity {code}",
            }

    return bundle


def parse_json_bytes(raw_bytes: bytes, filename: str) -> ParsedDatasetBundle:
    """Parse JSON objects or arrays containing companies, market records, filings, or feed items."""
    payload = json.loads(raw_bytes.decode("utf-8"))
    bundle = ParsedDatasetBundle()

    if isinstance(payload, dict):
        for comp in payload.get("companies", []):
            code = comp.get("code") or comp.get("company_code") or comp.get("company_id")
            if code:
                bundle.companies[code] = {
                    "code": code,
                    "sector": comp.get("sector", "UNCLASSIFIED"),
                    "market_cap_bucket": comp.get("market_cap_bucket", "UNKNOWN"),
                    "description": comp.get("description", f"Anonymised entity {code}"),
                }

        for mr in payload.get("market_records", []):
            code = mr.get("company_code") or mr.get("code") or mr.get("company_id")
            close_val = _safe_float(mr.get("close_price") or mr.get("close"))
            trade_date = mr.get("trade_date") or mr.get("date")
            if code and trade_date and close_val is not None:
                bundle.market_rows.append(
                    ParsedMarketRow(
                        company_code=code,
                        trade_date=str(trade_date)[:10],
                        close_price=close_val,
                        open_price=_safe_float(mr.get("open_price") or mr.get("open")),
                        high_price=_safe_float(mr.get("high_price") or mr.get("high")),
                        low_price=_safe_float(mr.get("low_price") or mr.get("low")),
                        volume=_safe_float(mr.get("volume")),
                        benchmark_close=_safe_float(mr.get("benchmark_close") or mr.get("benchmark")),
                    )
                )

        for fi in payload.get("feed_items", []):
            if fi.get("headline") and fi.get("content"):
                bundle.feed_rows.append(
                    ParsedFeedRow(
                        company_code=fi.get("company_code") or fi.get("company_id"),
                        headline=fi["headline"],
                        content=fi["content"],
                        source_identifier=fi.get("source_identifier", filename),
                        timestamp=fi.get("timestamp", "1970-01-01T00:00:00Z"),
                        category=fi.get("category", "market_news"),
                    )
                )

        for doc in payload.get("documents", []):
            if doc.get("content") or doc.get("text"):
                text = doc.get("content") or doc.get("text", "")
                bundle.documents.append(
                    {
                        "company_code": doc.get("company_code") or doc.get("company_id"),
                        "title": doc.get("title", filename),
                        "doc_type": doc.get("doc_type", "filing"),
                        "source_name": doc.get("source_name", filename),
                        "published_at": doc.get("published_at"),
                        "passages": chunk_text_into_passages(text),
                    }
                )
    elif isinstance(payload, list):
        # Treat list as either documents or feed items
        for item in payload:
            if not isinstance(item, dict):
                continue
            if item.get("headline") and item.get("content"):
                bundle.feed_rows.append(
                    ParsedFeedRow(
                        company_code=item.get("company_code") or item.get("company_id"),
                        headline=item["headline"],
                        content=item["content"],
                        source_identifier=item.get("source_identifier", filename),
                        timestamp=item.get("timestamp", "1970-01-01T00:00:00Z"),
                        category=item.get("category", "market_news"),
                    )
                )
            elif item.get("content") or item.get("text"):
                text = item.get("content") or item.get("text", "")
                bundle.documents.append(
                    {
                        "company_code": item.get("company_code") or item.get("company_id"),
                        "title": item.get("title", filename),
                        "doc_type": item.get("doc_type", "filing"),
                        "source_name": item.get("source_name", filename),
                        "published_at": item.get("published_at"),
                        "passages": chunk_text_into_passages(text),
                    }
                )
    return bundle


def parse_text_bytes(raw_bytes: bytes, filename: str, company_code: Optional[str] = None) -> ParsedDatasetBundle:
    """Parse TXT or Markdown filing documents."""
    text = raw_bytes.decode("utf-8", errors="replace")
    bundle = ParsedDatasetBundle()
    inferred_code = company_code
    if not inferred_code:
        m = re.search(r"(?:COMPANY|ENTITY|CODE)\s*[:\-]\s*([A-Z0-9_\-]+)", text[:500])
        if m:
            inferred_code = m.group(1)
    bundle.documents.append(
        {
            "company_code": inferred_code,
            "title": Path(filename).stem.replace("_", " ").title(),
            "doc_type": "filing",
            "source_name": filename,
            "published_at": None,
            "passages": chunk_text_into_passages(text),
        }
    )
    return bundle


def parse_pdf_bytes(raw_bytes: bytes, filename: str, company_code: Optional[str] = None) -> ParsedDatasetBundle:
    """Parse PDF filings page-by-page, preserving page numbers for citations."""
    reader = PdfReader(io.BytesIO(raw_bytes))
    all_passages: List[ParsedPassage] = []
    idx_offset = 0
    inferred_code = company_code

    for page_num, page in enumerate(reader.pages, start=1):
        page_text = (page.extract_text() or "").strip()
        if not page_text:
            continue
        if not inferred_code and page_num == 1:
            m = re.search(r"(?:COMPANY|ENTITY|CODE)\s*[:\-]\s*([A-Z0-9_\-]+)", page_text[:500])
            if m:
                inferred_code = m.group(1)
        page_passages = chunk_text_into_passages(page_text, page_number=page_num)
        for p in page_passages:
            p.passage_index = idx_offset
            idx_offset += 1
            all_passages.append(p)

    bundle = ParsedDatasetBundle()
    bundle.documents.append(
        {
            "company_code": inferred_code,
            "title": Path(filename).stem.replace("_", " ").title(),
            "doc_type": "pdf_filing",
            "source_name": filename,
            "published_at": None,
            "passages": all_passages,
        }
    )
    return bundle


def parse_file_bytes(
    raw_bytes: bytes,
    filename: str,
    company_code: Optional[str] = None,
) -> ParsedDatasetBundle:
    """Dispatch file parsing based on extension."""
    ext = Path(filename).suffix.lower()
    if ext == ".csv":
        return parse_csv_bytes(raw_bytes, filename)
    if ext == ".json":
        return parse_json_bytes(raw_bytes, filename)
    if ext in (".txt", ".md"):
        return parse_text_bytes(raw_bytes, filename, company_code=company_code)
    if ext == ".pdf":
        return parse_pdf_bytes(raw_bytes, filename, company_code=company_code)
    raise ValueError(f"Unsupported file format: {ext}")
