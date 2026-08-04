from pathlib import Path

from kb.parsing.markdown import parse_markdown

FIXTURE = Path(__file__).parent / "fixtures" / "sample.md"


def test_parses_all_headings_as_sections():
    doc = parse_markdown(FIXTURE)

    titles = [s.title for s in doc.sections]
    assert titles == [
        "Performance Fundamentals",
        "CPU Cache",
        "Memory Layout",
        "Concurrency",
    ]


def test_sections_record_heading_depth():
    doc = parse_markdown(FIXTURE)

    depths = {s.title: s.depth for s in doc.sections}
    assert depths["Performance Fundamentals"] == 0
    assert depths["CPU Cache"] == 1
    assert depths["Concurrency"] == 0


def test_subsections_point_at_their_parent():
    doc = parse_markdown(FIXTURE)

    by_title = {s.title: s for s in doc.sections}
    parent_ordinal = by_title["CPU Cache"].parent_ordinal
    assert parent_ordinal == by_title["Performance Fundamentals"].ordinal
    assert by_title["Performance Fundamentals"].parent_ordinal is None


def test_sections_are_canonical_and_cover_the_document():
    doc = parse_markdown(FIXTURE)

    assert all(s.origin == "canonical" for s in doc.sections)
    assert doc.sections[0].char_start == 0
    assert doc.sections[-1].char_end == len(doc.text)
    for earlier, later in zip(doc.sections, doc.sections[1:]):
        assert earlier.char_end == later.char_start


def test_document_metadata():
    doc = parse_markdown(FIXTURE)

    assert doc.kind == "markdown"
    assert doc.title == "Performance Fundamentals"
    assert len(doc.content_hash) == 64
    assert doc.page_breaks == []
    assert "cache lines are sixty-four bytes" in doc.text.lower()
