import pytest

from kb.hashing import normalise_text
from kb.parsing.epub import parse_epub
from tests.fixtures.make_epub import CHAPTERS, write_epub


@pytest.fixture
def epub_path(tmp_path):
    return write_epub(tmp_path / "test.epub")


def test_reads_metadata(epub_path):
    doc = parse_epub(epub_path)

    assert doc.kind == "epub"
    assert doc.title == "Test Book"
    assert doc.authors == ["Test Author"]
    assert len(doc.content_hash) == 64


def test_sections_come_from_the_toc(epub_path):
    doc = parse_epub(epub_path)

    assert [s.title for s in doc.sections] == [t for t, _ in CHAPTERS]
    assert all(s.origin == "canonical" for s in doc.sections)


def test_no_text_is_lost(epub_path):
    doc = parse_epub(epub_path)
    normalised = normalise_text(doc.text)

    for _, body in CHAPTERS:
        assert normalise_text(body) in normalised


def test_sections_are_contiguous_and_cover_the_text(epub_path):
    doc = parse_epub(epub_path)

    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_epubs_have_no_pages(epub_path):
    assert parse_epub(epub_path).page_breaks == []
