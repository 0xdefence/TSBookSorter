from kb.traits import compute_traits

PROSE = (
    "The cat sat on the mat. The dog ran to the park. "
    "Birds sing in the trees each morning."
)
CODE = """
```python
def add(a, b):
    return a + b
```
Use the function above.
"""
MATH = "Let f(x) = x^2 + 3x - 5, so that df/dx = 2x + 3 and \\sum_{i=1}^{n} i is known."


def test_reading_level_is_lower_for_simple_prose():
    simple = compute_traits("The cat sat. The dog ran. Birds sing.")
    complex_ = compute_traits(
        "Notwithstanding the aforementioned architectural considerations, "
        "the implementation necessitates comprehensive instrumentation."
    )

    assert simple.reading_level < complex_.reading_level


def test_code_density_is_higher_for_code_blocks():
    assert compute_traits(CODE).code_density > compute_traits(PROSE).code_density


def test_math_density_is_higher_for_formulae():
    assert compute_traits(MATH).math_density > compute_traits(PROSE).math_density


def test_densities_are_bounded():
    for text in (PROSE, CODE, MATH):
        traits = compute_traits(text)
        assert 0.0 <= traits.code_density <= 1.0
        assert 0.0 <= traits.math_density <= 1.0


def test_detects_figure_references():
    assert compute_traits("As shown in Figure 3, throughput drops.").has_diagrams is True
    assert compute_traits(PROSE).has_diagrams is False


def test_detects_language():
    assert compute_traits(PROSE).language == "en"


def test_empty_text_is_handled():
    traits = compute_traits("   ")

    assert traits.code_density == 0.0
    assert traits.math_density == 0.0
    assert traits.language is None
