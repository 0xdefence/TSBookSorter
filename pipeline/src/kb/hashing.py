"""Content-addressing helpers.

Chunk identity is the hash of *normalised* text, so that a re-parse producing
different whitespace does not invent a new chunk. Document identity is the hash
of the raw source bytes, unmodified.
"""

import hashlib
import re

_WHITESPACE = re.compile(r"\s+")


def normalise_text(text: str) -> str:
    """Collapse all whitespace runs to a single space and strip the ends."""
    return _WHITESPACE.sub(" ", text).strip()


def hash_bytes(data: bytes) -> str:
    """SHA-256 of raw bytes, as lowercase hex."""
    return hashlib.sha256(data).hexdigest()


def hash_text(text: str) -> str:
    """SHA-256 of whitespace-normalised text, as lowercase hex."""
    return hash_bytes(normalise_text(text).encode("utf-8"))
