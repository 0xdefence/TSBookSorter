"""Intrinsic chunk traits. These describe content and know nothing about learners.

`exposition` is deliberately absent — it is produced by the extraction call in
Plan 2, where it costs one extra field on a request already being made.
"""

import re

import py3langid
from pydantic import BaseModel

from kb.hashing import normalise_text

_CODE_FENCE = re.compile(r"```.*?```", re.DOTALL)
_INLINE_CODE = re.compile(r"`[^`]+`")
_CODE_TOKEN = re.compile(r"[{}();=<>\[\]]|\b(def|class|function|return|import|const|var)\b")

# Narrow deliberately. A bare `[=+\-*/^_]` plus `\b\d+\.?\d*\b` scored the sentence
# "The meeting on 2024-01-15 covered well-known topics." at 0.857 — higher than a
# real formula — because dates, hyphenated words and numbered lists all matched.
# Operators only count when flanked by whitespace or digits, and `-` is excluded
# entirely since hyphenation is far more common than subtraction in prose.
_MATH_TOKEN = re.compile(
    r"\\[a-zA-Z]+"                          # LaTeX commands
    r"|[∑∫√≤≥≠∈∀∃±×÷πΔθλμσ]"                # mathematical unicode
    r"|(?<=[\s\d])[=+*/^](?=[\s\d])"        # operators flanked by space or digit
    r"|\b\d+\s*[=+*/^]\s*\d+\b"             # inline arithmetic
)

_FIGURE = re.compile(r"\b(figure|fig\.|diagram|chart|table|illustration)\s*\d*", re.IGNORECASE)

_SENTENCE_END = re.compile(r"[.!?]+")
_VOWEL_GROUP = re.compile(r"[aeiouy]+")
_WORD = re.compile(r"[A-Za-z][A-Za-z'-]*")


def _syllables(word: str) -> int:
    """Heuristic syllable count: vowel groups, less a silent trailing 'e'."""
    word = word.lower()
    groups = len(_VOWEL_GROUP.findall(word))
    if word.endswith("e") and groups > 1 and not word.endswith(("le", "ee", "ye")):
        groups -= 1
    return max(groups, 1)


def flesch_kincaid_grade(text: str) -> float:
    """US grade level: 0.39 x (words/sentences) + 11.8 x (syllables/word) - 15.59.

    Computed directly rather than via textstat, which pulls in nltk. nltk 3.10's
    CWE-427 import guard refuses to load whenever the virtualenv sits inside the
    project directory — uv's default layout — which broke every non-pytest entry
    point. One formula did not justify that dependency.
    """
    words = _WORD.findall(text)
    if not words:
        return 0.0

    sentences = max(len(_SENTENCE_END.findall(text)), 1)
    syllables = sum(_syllables(word) for word in words)

    return round(
        0.39 * (len(words) / sentences) + 11.8 * (syllables / len(words)) - 15.59, 2
    )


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

    # Measure fenced and unfenced code separately, then take the larger. Summing
    # them double-counted: the token regex re-matched tokens already inside the
    # fence, pushing the brief's own 4-line fixture to 1.095 before clamping and
    # turning a density into a has-code-or-not boolean.
    fenced_chars = sum(len(m.group(0)) for m in _CODE_FENCE.finditer(text))
    fenced_ratio = min(fenced_chars / max(len(text), 1), 1.0)

    outside = _CODE_FENCE.sub(" ", text)
    outside_words = len(normalise_text(outside).split())
    unfenced_ratio = min(
        _density(_INLINE_CODE, outside, outside_words)
        + _density(_CODE_TOKEN, outside, outside_words),
        1.0,
    )

    code_density = max(fenced_ratio, unfenced_ratio)

    try:
        language, _ = py3langid.classify(normalised)
    except Exception:
        language = None

    return ChunkTraits(
        reading_level=flesch_kincaid_grade(normalised),
        math_density=_density(_MATH_TOKEN, text, word_count),
        code_density=code_density,
        has_diagrams=bool(_FIGURE.search(text)),
        language=language,
    )
