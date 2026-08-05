"""Turn a parsed document into content-addressed chunks.

Canonical sections that fit the target become one chunk each. Anything longer is
split on paragraph boundaries. Semantic splitting arrives in Plan 2 with embeddings.
"""

import math
import re
from bisect import bisect_right
from typing import Literal

from pydantic import BaseModel

from kb.hashing import hash_text, normalise_text
from kb.parsing.base import ParsedDocument

ChunkStrategy = Literal["canonical_section", "semantic_split", "fixed_window"]

# Deliberately a plain default rather than a Settings lookup: segmentation touches
# no database, so it must not require KB_DATABASE_URL to be configured. Same
# reasoning as DEFAULT_MIN_CHARS_PER_PAGE in parsing/pdf.py.
DEFAULT_TARGET_CHUNK_TOKENS = 800

_PARAGRAPH = re.compile(r"\n\s*\n")


class ChunkDraft(BaseModel):
    ordinal: int
    section_ordinal: int | None
    text: str
    content_hash: str
    token_count: int
    char_start: int
    char_end: int
    page_start: int | None = None
    page_end: int | None = None
    strategy: ChunkStrategy


def estimate_tokens(text: str) -> int:
    """Approximate token count. Real counts come from the API's usage response."""
    words = len(normalise_text(text).split())
    return math.ceil(words * 1.3)


def _page_for_offset(page_breaks: list[int], offset: int) -> int | None:
    """1-based page number for a character offset, or None if the source has no pages."""
    if not page_breaks:
        return None
    return bisect_right(page_breaks, offset) + 1


def _split_long_section(text: str, base_offset: int, target: int) -> list[tuple[str, int, int]]:
    """Split on paragraph boundaries into windows near the target token count."""
    pieces: list[tuple[str, int, int]] = []
    cursor = 0
    buffer_start = 0
    buffer: list[str] = []

    for part in _PARAGRAPH.split(text):
        if not part.strip():
            cursor += len(part)
            continue

        start = text.index(part, cursor)
        cursor = start + len(part)

        candidate = buffer + [part]
        if buffer and estimate_tokens(" ".join(candidate)) > target:
            body = text[buffer_start:start]
            pieces.append((body, base_offset + buffer_start, base_offset + start))
            buffer = [part]
            buffer_start = start
        else:
            if not buffer:
                buffer_start = start
            buffer = candidate

    if buffer:
        pieces.append((text[buffer_start:], base_offset + buffer_start, base_offset + len(text)))

    return pieces


def segment(
    doc: ParsedDocument, target_chunk_tokens: int = DEFAULT_TARGET_CHUNK_TOKENS
) -> list[ChunkDraft]:
    target = target_chunk_tokens
    drafts: list[ChunkDraft] = []

    for section in doc.sections:
        body = doc.text[section.char_start : section.char_end]
        if not body.strip():
            continue

        if estimate_tokens(body) <= target:
            windows = [(body, section.char_start, section.char_end)]
            strategy: ChunkStrategy = (
                "canonical_section" if section.origin == "canonical" else "fixed_window"
            )
        else:
            windows = _split_long_section(body, section.char_start, target)
            strategy = "fixed_window"

        for text, char_start, char_end in windows:
            if not text.strip():
                continue
            drafts.append(
                ChunkDraft(
                    ordinal=len(drafts),
                    section_ordinal=section.ordinal,
                    text=text,
                    content_hash=hash_text(text),
                    token_count=estimate_tokens(text),
                    char_start=char_start,
                    char_end=char_end,
                    page_start=_page_for_offset(doc.page_breaks, char_start),
                    page_end=_page_for_offset(doc.page_breaks, max(char_end - 1, char_start)),
                    strategy=strategy,
                )
            )

    return drafts
