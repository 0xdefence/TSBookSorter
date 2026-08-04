"""Markdown parser. Sections come from ATX heading hierarchy."""

import re
from pathlib import Path

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError

_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$", re.MULTILINE)


def parse_markdown(path: Path) -> ParsedDocument:
    raw = path.read_bytes()
    text = raw.decode("utf-8")

    matches = list(_HEADING.finditer(text))
    if not matches:
        raise ParseError(f"{path}: no headings found; cannot derive sections")

    sections: list[ParsedSection] = []
    # Stack of (depth, ordinal) for resolving parents.
    open_parents: list[tuple[int, int]] = []

    for ordinal, match in enumerate(matches):
        depth = len(match.group(1)) - 1
        start = match.start()
        end = matches[ordinal + 1].start() if ordinal + 1 < len(matches) else len(text)

        while open_parents and open_parents[-1][0] >= depth:
            open_parents.pop()
        parent_ordinal = open_parents[-1][1] if open_parents else None
        open_parents.append((depth, ordinal))

        sections.append(
            ParsedSection(
                title=match.group(2),
                depth=depth,
                ordinal=ordinal,
                char_start=start,
                char_end=end,
                origin="canonical",
                parent_ordinal=parent_ordinal,
            )
        )

    return ParsedDocument(
        kind="markdown",
        source_uri=str(path),
        content_hash=hash_bytes(raw),
        title=sections[0].title,
        text=text,
        sections=sections,
    )
