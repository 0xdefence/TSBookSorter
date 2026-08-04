from kb.hashing import hash_bytes, hash_text, normalise_text


def test_normalise_collapses_whitespace_and_strips():
    assert normalise_text("  hello   \n\t world \n") == "hello world"


def test_hash_text_is_stable_across_whitespace_differences():
    assert hash_text("hello world") == hash_text("hello    world")
    assert hash_text("hello world") == hash_text("\n hello \t world \n")


def test_hash_text_differs_for_different_content():
    assert hash_text("hello world") != hash_text("hello worlds")


def test_hash_bytes_is_exact_and_not_normalised():
    assert hash_bytes(b"a b") != hash_bytes(b"a  b")


def test_hashes_are_64_char_lowercase_hex():
    digest = hash_text("anything")
    assert len(digest) == 64
    assert digest == digest.lower()
    assert all(c in "0123456789abcdef" for c in digest)
