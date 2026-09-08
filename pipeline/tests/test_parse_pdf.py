import pytest

from kb.hashing import normalise_text
from kb.parsing.base import ParseError
from kb.parsing.dispatch import parse
from kb.parsing.pdf import parse_pdf
from tests.fixtures.make_pdf import (
    OUTLINE_CHAPTERS,
    PAGES,
    write_outlined_pdf,
    write_scanned_pdf,
    write_text_pdf,
)


@pytest.fixture
def text_pdf(tmp_path):
    return write_text_pdf(tmp_path / "text.pdf")


def test_extracts_text_from_every_page(text_pdf):
    doc = parse_pdf(text_pdf)
    normalised = normalise_text(doc.text)

    for line in PAGES:
        assert normalise_text(line) in normalised


def test_records_page_breaks(text_pdf):
    doc = parse_pdf(text_pdf)

    assert doc.kind == "pdf"
    assert len(doc.page_breaks) == 1  # one break between two pages
    assert 0 < doc.page_breaks[0] < len(doc.text)


def test_pdf_without_outline_gets_one_synthetic_section(text_pdf):
    doc = parse_pdf(text_pdf)

    assert len(doc.sections) == 1
    assert doc.sections[0].origin == "synthetic"
    assert doc.sections[0].char_end == len(doc.text)


def test_scanned_pdf_is_rejected_loudly(tmp_path):
    scanned = write_scanned_pdf(tmp_path / "scanned.pdf")

    with pytest.raises(ParseError, match="extractable text"):
        parse_pdf(scanned)


def test_outlined_pdf_gets_canonical_sections(tmp_path):
    """The path a real book takes. Without this the canonical branch is untested."""
    outlined = write_outlined_pdf(tmp_path / "outlined.pdf")

    doc = parse_pdf(outlined)

    assert [s.title for s in doc.sections] == OUTLINE_CHAPTERS
    assert all(s.origin == "canonical" for s in doc.sections)


def test_outlined_pdf_sections_are_contiguous(tmp_path):
    """Verifies the contiguity constraint on the branch that can actually break it."""
    outlined = write_outlined_pdf(tmp_path / "outlined.pdf")

    doc = parse_pdf(outlined)

    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_parsing_needs_no_database_configuration(tmp_path, monkeypatch):
    """parse_pdf touches no database, so it must not require KB_DATABASE_URL."""
    monkeypatch.delenv("KB_DATABASE_URL", raising=False)
    text = write_text_pdf(tmp_path / "text.pdf")

    assert parse_pdf(text).kind == "pdf"


def test_dispatch_selects_parser_by_suffix(text_pdf):
    assert parse(text_pdf).kind == "pdf"


def test_dispatch_rejects_unknown_types(tmp_path):
    unknown = tmp_path / "notes.rtf"
    unknown.write_text("x")

    with pytest.raises(ParseError, match="unsupported"):
        parse(unknown)
