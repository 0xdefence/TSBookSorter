import pytest

from kb.hashing import normalise_text
from kb.parsing.base import ParseError
from kb.parsing.dispatch import parse
from kb.parsing.pdf import parse_pdf
from tests.fixtures.make_pdf import PAGES, write_scanned_pdf, write_text_pdf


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


def test_dispatch_selects_parser_by_suffix(text_pdf):
    assert parse(text_pdf).kind == "pdf"


def test_dispatch_rejects_unknown_types(tmp_path):
    unknown = tmp_path / "notes.rtf"
    unknown.write_text("x")

    with pytest.raises(ParseError, match="unsupported"):
        parse(unknown)
