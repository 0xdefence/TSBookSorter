import pytest

from kb.hashing import normalise_text
from kb.parsing.base import ParsedDocument, ParsedSection
from kb.segment import (
    DEFAULT_TARGET_CHUNK_TOKENS,
    ChunkDraft,
    estimate_tokens,
    segment,
)


def make_doc(sections_text: list[str], titles: list[str]) -> ParsedDocument:
    text = ""
    sections = []
    for ordinal, (body, title) in enumerate(zip(sections_text, titles)):
        start = len(text)
        text += body
        sections.append(
            ParsedSection(
                title=title,
                depth=0,
                ordinal=ordinal,
                char_start=start,
                char_end=len(text),
                origin="canonical",
            )
        )
    return ParsedDocument(
        kind="markdown",
        source_uri="test.md",
        content_hash="0" * 64,
        text=text,
        sections=sections,
    )


def test_estimate_tokens_scales_with_word_count():
    assert estimate_tokens("one two three four") == 6  # ceil(4 * 1.3)
    assert estimate_tokens("") == 0


def test_short_section_becomes_one_canonical_chunk():
    doc = make_doc(["A short section about caches.\n\n"], ["Cache"])

    chunks = segment(doc)

    assert len(chunks) == 1
    assert chunks[0].strategy == "canonical_section"
    assert chunks[0].section_ordinal == 0
    assert chunks[0].ordinal == 0


def test_long_section_is_split_into_fixed_windows():
    paragraph = ("word " * 400).strip() + "\n\n"
    doc = make_doc([paragraph * 4], ["Long"])

    chunks = segment(doc)

    assert len(chunks) > 1
    assert all(c.strategy == "fixed_window" for c in chunks)
    assert all(c.section_ordinal == 0 for c in chunks)


def test_chunks_respect_the_target_size():
    """Assert against the target itself, not a multiple of it.

    Each paragraph here is ~520 tokens against an 800 target, so every chunk
    should come in under the target. A `<= target * 2` bound would still pass
    if the buffer flushed a paragraph late (~1040 tokens), which is exactly the
    bug class this test is named for. A chunk may only exceed the target when a
    single paragraph does, since paragraphs are never split internally.
    """
    paragraph = ("word " * 400).strip() + "\n\n"
    doc = make_doc([paragraph * 4], ["Long"])

    for chunk in segment(doc):
        assert chunk.token_count <= DEFAULT_TARGET_CHUNK_TOKENS


def test_segmenting_needs_no_database_configuration(monkeypatch):
    """segment() touches no database, so it must not require KB_DATABASE_URL."""
    monkeypatch.delenv("KB_DATABASE_URL", raising=False)
    doc = make_doc(["A short section about caches.\n\n"], ["Cache"])

    assert len(segment(doc)) == 1


def test_ordinals_are_contiguous_from_zero():
    doc = make_doc(["First part.\n\n", "Second part.\n\n"], ["One", "Two"])

    chunks = segment(doc)

    assert [c.ordinal for c in chunks] == list(range(len(chunks)))


def test_no_text_is_lost():
    """The invariant that protects everything downstream."""
    paragraph = ("word " * 300).strip() + "\n\n"
    doc = make_doc([paragraph * 3, "A shorter closing section.\n\n"], ["Long", "Short"])

    rejoined = normalise_text(" ".join(c.text for c in segment(doc)))

    assert rejoined == normalise_text(doc.text)


def test_content_hash_is_set_and_stable():
    doc = make_doc(["Identical body text.\n\n"], ["S"])

    first = segment(doc)
    second = segment(doc)

    assert first[0].content_hash == second[0].content_hash
    assert len(first[0].content_hash) == 64


def test_page_numbers_are_none_without_page_breaks():
    doc = make_doc(["No pages here.\n\n"], ["S"])

    assert segment(doc)[0].page_start is None


def test_page_numbers_are_derived_when_page_breaks_exist():
    doc = make_doc(["Page one body.\n\n", "Page two body.\n\n"], ["One", "Two"])
    doc.page_breaks = [doc.sections[1].char_start]

    chunks = segment(doc)

    assert chunks[0].page_start == 1
    assert chunks[-1].page_start == 2
