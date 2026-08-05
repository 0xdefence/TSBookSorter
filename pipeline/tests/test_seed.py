from pathlib import Path

import pytest

from kb.seed import load_bookshelf, seed_works

BOOKSHELF = Path(__file__).resolve().parents[2] / "src" / "data" / "bookShelf.ts"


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

    first = seed_works(db_conn, works)
    second = seed_works(db_conn, works)

    assert first == 39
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
