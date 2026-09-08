"""Choose a parser by file extension."""

from pathlib import Path

from kb.parsing.base import ParsedDocument, ParseError
from kb.parsing.epub import parse_epub
from kb.parsing.markdown import parse_markdown
from kb.parsing.pdf import parse_pdf

_PARSERS = {
    ".epub": parse_epub,
    ".pdf": parse_pdf,
    ".md": parse_markdown,
    ".markdown": parse_markdown,
}


def parse(path: Path) -> ParsedDocument:
    parser = _PARSERS.get(path.suffix.lower())
    if parser is None:
        raise ParseError(
            f"{path}: unsupported source type '{path.suffix}'. "
            f"Supported: {', '.join(sorted(_PARSERS))}"
        )
    return parser(path)
