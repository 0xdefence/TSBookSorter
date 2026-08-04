"""Intrinsic chunk traits. These describe content and know nothing about learners.

`exposition` is deliberately absent — it is produced by the extraction call in
Plan 2, where it costs one extra field on a request already being made.
"""

import re

import py3langid
import textstat
from pydantic import BaseModel

from kb.hashing import normalise_text

_CODE_FENCE = re.compile(r"```.*?```", re.DOTALL)
_INLINE_CODE = re.compile(r"`[^`]+`")
_CODE_TOKEN = re.compile(r"[{}();=<>\[\]]|\b(def|class|function|return|import|const|var)\b")
_MATH_TOKEN = re.compile(r"[=+\-*/^_]|\\[a-zA-Z]+|\b\d+\.?\d*\b|[∑∫√≤≥≠∈]")
_FIGURE = re.compile(r"\b(figure|fig\.|diagram|chart|table|illustration)\s*\d*", re.IGNORECASE)


class ChunkTraits(BaseModel):
    reading_level: float
    math_density: float
    code_density: float
    has_diagrams: bool
    language: str | None


def _density(pattern: re.Pattern[str], text: str, word_count: int) -> float:
    if word_count == 0:
        return 0.0
    return min(len(pattern.findall(text)) / word_count, 1.0)


def compute_traits(text: str) -> ChunkTraits:
    normalised = normalise_text(text)
    words = normalised.split()
    word_count = len(words)

    if word_count == 0:
        return ChunkTraits(
            reading_level=0.0,
            math_density=0.0,
            code_density=0.0,
            has_diagrams=False,
            language=None,
        )

    fenced_chars = sum(len(m) for m in _CODE_FENCE.findall(text))
    fenced_ratio = min(fenced_chars / max(len(text), 1), 1.0)
    code_density = min(
        fenced_ratio
        + _density(_INLINE_CODE, text, word_count)
        + _density(_CODE_TOKEN, text, word_count),
        1.0,
    )

    try:
        language, _ = py3langid.classify(normalised)
    except Exception:
        language = None

    return ChunkTraits(
        reading_level=float(textstat.flesch_kincaid_grade(normalised)),
        math_density=_density(_MATH_TOKEN, text, word_count),
        code_density=code_density,
        has_diagrams=bool(_FIGURE.search(text)),
        language=language,
    )
