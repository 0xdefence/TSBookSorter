import pytest

from kb.seed_graph import DEMO_RESOLUTION_VERSION, seed_demo_graph

pytestmark = pytest.mark.db


@pytest.fixture
def seeded(db_conn):
    """Seed the works catalogue, then the demo graph, in one transaction."""
    from pathlib import Path

    from kb.seed import load_bookshelf, seed_works

    catalogue = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"
    seed_works(db_conn, load_bookshelf(catalogue))
    return seed_demo_graph(db_conn)


def test_seeds_four_waypoints_across_two_trails(seeded, db_conn):
    assert seeded.stages == 4
    with db_conn.cursor() as cur:
        cur.execute(
            "select count(distinct d.work_id) from stages s "
            "join documents d on d.id = s.document_id"
        )
        assert cur.fetchone()[0] == 2


def test_every_waypoint_teaches_at_least_one_concept(seeded, db_conn):
    with db_conn.cursor() as cur:
        cur.execute(
            "select s.title from stages s "
            "where not exists (select 1 from stage_concepts sc "
            "                  where sc.stage_id = s.id)"
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_there_is_exactly_one_cross_work_prerequisite(seeded, db_conn):
    """The detour spur is the whole reason the second trail exists.

    A fixture with only same-work prerequisites cannot exercise the one
    topology decision the design makes, so this asserts the spur is present
    and that there is exactly one of it -- not zero, and not accidentally
    many, which would make the trail layout test ambiguous.
    """
    with db_conn.cursor() as cur:
        cur.execute(
            "select count(*) from stage_prereqs sp "
            "join stages dep  on dep.id  = sp.stage_id "
            "join stages pre  on pre.id  = sp.prerequisite_stage_id "
            "join documents dd on dd.id = dep.document_id "
            "join documents pd on pd.id = pre.document_id "
            "where dd.work_id <> pd.work_id"
        )
        assert cur.fetchone()[0] == 1


def test_every_concept_is_first_taught_somewhere(seeded, db_conn):
    """A concept with no first_taught_chunk_id cannot supply a detour excerpt."""
    with db_conn.cursor() as cur:
        cur.execute(
            "select canonical_name from concepts "
            "where resolution_version = %s and first_taught_chunk_id is null",
            (DEMO_RESOLUTION_VERSION,),
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_every_card_tests_at_least_one_concept(seeded, db_conn):
    """A card with no concept can never open the gate -- it is dead weight."""
    with db_conn.cursor() as cur:
        cur.execute(
            "select f.question from flashcards f "
            "where not exists (select 1 from flashcard_concepts fc "
            "                  where fc.flashcard_id = f.id)"
        )
        assert [row[0] for row in cur.fetchall()] == []


def test_seeding_twice_is_idempotent(db_conn):
    from pathlib import Path

    from kb.seed import load_bookshelf, seed_works

    catalogue = Path(__file__).resolve().parents[1] / "fixtures" / "bookShelf.ts"
    seed_works(db_conn, load_bookshelf(catalogue))

    first = seed_demo_graph(db_conn)
    second = seed_demo_graph(db_conn)

    assert first.stages == second.stages
    with db_conn.cursor() as cur:
        cur.execute("select count(*) from stages")
        assert cur.fetchone()[0] == first.stages
