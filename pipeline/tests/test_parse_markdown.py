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


def test_siblings_share_a_parent_rather_than_nesting():
    """Without this, flipping the stack's `>=` to `>` leaves every other test green."""
    doc = parse_markdown(FIXTURE)
    by_title = {s.title: s for s in doc.sections}

    # Memory Layout is a sibling of CPU Cache, not nested beneath it.
    assert (
        by_title["Memory Layout"].parent_ordinal
        == by_title["Performance Fundamentals"].ordinal
    )
    # Concurrency is a new top-level heading: the stack must fully unwind.
    assert by_title["Concurrency"].parent_ordinal is None


def test_content_before_the_first_heading_becomes_a_synthetic_section(tmp_path):
    """Otherwise that text is in doc.text but in no section, and segment() drops it."""
    path = tmp_path / "preamble.md"
    path.write_text("Intro paragraph with no heading.\n\n# First Heading\n\nBody.\n")

    doc = parse_markdown(path)

    assert doc.sections[0].origin == "synthetic"
    assert doc.sections[0].char_start == 0
    assert doc.sections[1].title == "First Heading"
    assert doc.sections[0].char_end == doc.sections[1].char_start
    assert doc.sections[-1].char_end == len(doc.text)


def test_hash_comments_inside_code_fences_are_not_headings(tmp_path):
    path = tmp_path / "code.md"
    path.write_text(
        "# Real Heading\n\n"
        "```python\n"
        "# not a heading\n"
        "x = 1\n"
        "```\n\n"
        "More prose.\n"
    )

    doc = parse_markdown(path)

    assert [s.title for s in doc.sections] == ["Real Heading"]
    assert doc.sections[-1].char_end == len(doc.text)


def test_document_metadata():
    doc = parse_markdown(FIXTURE)

    assert doc.kind == "markdown"
    assert doc.title == "Performance Fundamentals"
    assert len(doc.content_hash) == 64
    assert doc.page_breaks == []
    assert "cache lines are sixty-four bytes" in doc.text.lower()
