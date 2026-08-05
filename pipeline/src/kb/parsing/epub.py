"""EPUB parser. Document order comes from the spine; titles from the NCX/nav TOC."""

from pathlib import Path

import ebooklib
from bs4 import BeautifulSoup
from ebooklib import epub

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError


def _href_key(href: str) -> str:
    """Normalise an href to just its filename, stripping any OPF directory
    prefix and URL fragment.

    ebooklib's `item.get_name()` returns the path as stored in the EPUB's
    manifest (e.g. "OEBPS/ch0.xhtml"), while TOC/NCX `content src` values are
    typically relative to the OPF file's own directory (e.g. "ch0.xhtml").
    Comparing the two directly can silently miss every match, so both sides
    of the lookup go through this same normalisation.
    """
    return Path(href.split("#")[0]).name


def _toc_titles(book: epub.EpubBook) -> dict[str, str]:
    """Map href filename -> TOC title, flattening nested navPoints."""
    titles: dict[str, str] = {}

    def walk(entries) -> None:
        for entry in entries:
            if isinstance(entry, (list, tuple)):
                walk(entry)
            elif isinstance(entry, epub.Link):
                titles[_href_key(entry.href)] = entry.title
            elif isinstance(entry, epub.Section):
                if entry.href:
                    titles[_href_key(entry.href)] = entry.title

    walk(book.toc)
    return titles


def _document_text(item) -> str:
    soup = BeautifulSoup(item.get_content(), "lxml")
    for tag in soup(["script", "style"]):
        tag.decompose()
    return soup.get_text(separator=" ", strip=True)


def parse_epub(path: Path) -> ParsedDocument:
    raw = path.read_bytes()
    try:
        book = epub.read_epub(str(path))
    except Exception as exc:  # ebooklib raises a variety of types
        raise ParseError(f"{path}: could not read EPUB: {exc}") from exc

    toc_titles = _toc_titles(book)

    parts: list[str] = []
    sections: list[ParsedSection] = []
    cursor = 0

    for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
        body = _document_text(item)
        if not body.strip():
            continue

        block = body + "\n\n"
        start = cursor
        cursor += len(block)
        parts.append(block)

        name_key = _href_key(item.get_name())
        sections.append(
            ParsedSection(
                title=toc_titles.get(name_key, item.get_name()),
                depth=0,
                ordinal=len(sections),
                char_start=start,
                char_end=cursor,
                origin="canonical" if name_key in toc_titles else "synthetic",
            )
        )

    if not sections:
        raise ParseError(f"{path}: EPUB contained no readable text")

    text = "".join(parts)
    sections[-1].char_end = len(text)

    metadata_title = book.get_metadata("DC", "title")
    metadata_authors = book.get_metadata("DC", "creator")

    return ParsedDocument(
        kind="epub",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=metadata_title[0][0] if metadata_title else None,
        authors=[a[0] for a in metadata_authors],
        text=text,
        sections=sections,
    )
