"""Markdown parser. Sections come from ATX heading hierarchy."""

import re
from pathlib import Path

from kb.hashing import hash_bytes
from kb.parsing.base import ParsedDocument, ParsedSection, ParseError

_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$", re.MULTILINE)
_FENCE = re.compile(r"^(```|~~~)[^\n]*\n.*?^\1[^\n]*$", re.MULTILINE | re.DOTALL)


def _mask_code_fences(text: str) -> str:
    """Blank out fenced code blocks while preserving every character offset.

    A `# comment` at the start of a line inside a code fence is not a heading,
    and this corpus is programming books, so that input is likely rather than
    exotic. Replacing fence bodies with same-length filler keeps match offsets
    valid against the original text.
    """

    def blank(match: re.Match[str]) -> str:
        return "".join("\n" if char == "\n" else " " for char in match.group(0))

    return _FENCE.sub(blank, text)


def parse_markdown(path: Path) -> ParsedDocument:
    raw = path.read_bytes()
    text = raw.decode("utf-8")

    matches = list(_HEADING.finditer(_mask_code_fences(text)))
    if not matches:
        raise ParseError(f"{path}: no headings found; cannot derive sections")

    sections: list[ParsedSection] = []
    # Stack of (depth, ordinal) for resolving parents.
    open_parents: list[tuple[int, int]] = []

    # Content before the first heading belongs to no heading, but the contract
    # requires sections to cover the whole document. Without this, that text is
    # in `doc.text` yet in no section, so segment() silently drops it.
    if matches[0].start() > 0:
        sections.append(
            ParsedSection(
                title="Preamble",
                depth=0,
                ordinal=0,
                char_start=0,
                char_end=matches[0].start(),
                origin="synthetic",
                parent_ordinal=None,
            )
        )

    for index, match in enumerate(matches):
        depth = len(match.group(1)) - 1
        start = match.start()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)

        while open_parents and open_parents[-1][0] >= depth:
            open_parents.pop()
        parent_ordinal = open_parents[-1][1] if open_parents else None

        ordinal = len(sections)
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
        title=matches[0].group(2),
        text=text,
        sections=sections,
    )
