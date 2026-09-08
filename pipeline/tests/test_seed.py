from pathlib import Path

import pytest

from kb.seed import load_bookshelf, seed_works

BOOKSHELF = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"


def test_loads_every_book_from_the_typescript_catalogue():
    works = load_bookshelf(BOOKSHELF)

    assert len(works) == 39


def test_parses_fields_of_a_known_book():
    works = load_bookshelf(BOOKSHELF)

    by_title = {w.title: w for w in works}
    book = by_title["AI and Machine Learning for Coders"]

    assert book.authors == ["Laurence Moroney"]
    assert "Python" in book.subjects
    assert book.stated_difficulty == "intermediate"
    assert book.page_count == 390


@pytest.mark.db
def test_seeding_is_idempotent(db_conn):
    works = load_bookshelf(BOOKSHELF)

    # The first call's return value is intentionally not asserted here. The
    # CLI (`kb seed`, `kb seed-graph`) commits works rows outside any test
    # transaction, and the developer workflow requires having run it -- so on
    # a machine that has, the works table is already non-empty when this test
    # starts and the first call inserts 0, not 39. Asserting emptiness would
    # make this test state-dependent instead of testing idempotency, which is
    # what it is named for: a second seed must insert nothing, and the
    # catalogue must end up complete.
    seed_works(db_conn, works)
    second = seed_works(db_conn, works)

    assert second == 0

    with db_conn.cursor() as cur:
        cur.execute("select count(*) from works")
        assert cur.fetchone()[0] == 39


@pytest.mark.db
def test_seeded_works_carry_difficulty_as_metadata_only(db_conn):
    seed_works(db_conn, load_bookshelf(BOOKSHELF))

    with db_conn.cursor() as cur:
        cur.execute(
            "select stated_difficulty from works "
            "where title = 'The Art of Writing Efficient Programs'"
        )
        assert cur.fetchone()[0] == "expert"
