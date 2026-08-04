"""PDF parser. Text and page offsets from pypdf; sections from the outline if present."""

from pathlib import Path

from pypdf import PdfReader

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError

# A PDF averaging fewer than this many extractable characters per page is treated
# as scanned. Deliberately a plain default rather than a Settings lookup: parsing
# touches no database, so it must not require KB_DATABASE_URL to be configured.
DEFAULT_MIN_CHARS_PER_PAGE = 50


def _outline_titles(reader: PdfReader) -> list[tuple[str, int]]:
    """Return (title, page_index) for each top-level outline entry, in order."""
    entries: list[tuple[str, int]] = []
    try:
        outline = reader.outline
    except Exception:
        return entries

    def walk(items) -> None:
        for item in items:
            if isinstance(item, list):
                walk(item)
                continue
            try:
                page_index = reader.get_destination_page_number(item)
            except Exception:
                continue
            title = getattr(item, "title", None)
            if title:
                entries.append((str(title), page_index))

    walk(outline)
    entries.sort(key=lambda e: e[1])
    return entries


def parse_pdf(
    path: Path, min_chars_per_page: int = DEFAULT_MIN_CHARS_PER_PAGE
) -> ParsedDocument:
    raw = path.read_bytes()
    try:
        reader = PdfReader(str(path))
    except Exception as exc:
        raise ParseError(f"{path}: could not read PDF: {exc}") from exc

    page_texts = [(page.extract_text() or "") for page in reader.pages]
    if not page_texts:
        raise ParseError(f"{path}: PDF has no pages")

    total_chars = sum(len(t.strip()) for t in page_texts)
    threshold = min_chars_per_page * len(page_texts)
    if total_chars < threshold:
        raise ParseError(
            f"{path}: only {total_chars} characters of extractable text across "
            f"{len(page_texts)} pages — likely a scanned PDF. OCR is out of scope."
        )

    parts: list[str] = []
    page_starts: list[int] = []
    cursor = 0
    for page_text in page_texts:
        page_starts.append(cursor)
        block = page_text + "\n\n"
        parts.append(block)
        cursor += len(block)

    text = "".join(parts)

    outline = _outline_titles(reader)
    sections: list[ParsedSection] = []
    if outline:
        for ordinal, (title, page_index) in enumerate(outline):
            start = page_starts[min(page_index, len(page_starts) - 1)]
            end = (
                page_starts[min(outline[ordinal + 1][1], len(page_starts) - 1)]
                if ordinal + 1 < len(outline)
                else len(text)
            )
            sections.append(
                ParsedSection(
                    title=title,
                    depth=0,
                    ordinal=ordinal,
                    char_start=start,
                    char_end=end,
                    origin="canonical",
                )
            )
        sections[0].char_start = 0
        sections[-1].char_end = len(text)
    else:
        sections.append(
            ParsedSection(
                title=path.stem,
                depth=0,
                ordinal=0,
                char_start=0,
                char_end=len(text),
                origin="synthetic",
            )
        )

    metadata = reader.metadata or {}
    author = metadata.get("/Author")

    return ParsedDocument(
        kind="pdf",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=metadata.get("/Title") or path.stem,
        authors=[str(author)] if author else [],
        text=text,
        sections=sections,
        page_breaks=page_starts[1:],
    )
