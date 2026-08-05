"""A hand-authored graph shaped like real pipeline output.

Plan 2 of the v0 pipeline produces concepts, edges, cards and stages. Until it
does, the frontend needs something honest to render. This writes that fixture.

It is NOT a substitute for extraction and it must never run against a database
holding real extracted rows: everything it writes carries
resolution_version = 'demo-seed-v1' and it deletes that generation before
rewriting, so real output (which carries a different version) is untouched.

The two works and the prerequisite between them are real. Computer Systems
teaches spatial locality; false sharing in Efficient Programs cannot be
understood without it. A fixture whose prerequisites are nonsense would make
the trail look right while teaching nothing about whether the layout works.
"""

from uuid import UUID

import psycopg
from pydantic import BaseModel

DEMO_RESOLUTION_VERSION = "demo-seed-v1"
DEMO_MODEL = "demo-seed"
DEMO_PROMPT_VERSION = "demo-seed-v1"

PREREQUISITE_WORK = "Computer Systems: A Programmer's Perspective (2nd Edition)"
PRIMARY_WORK = "The Art of Writing Efficient Programs"


class SeedGraphResult(BaseModel):
    works: int
    stages: int
    concepts: int
    flashcards: int


# Each waypoint: (ordinal, title, page_start, page_end, concepts, cards)
# A concept is (name, definition, excerpt) -- the excerpt becomes the chunk
# text, which is what a detour quotes.
# A card is (kind, question, answer, concept_name).

_PREREQUISITE_WAYPOINTS = [
    (
        0,
        "The Memory Hierarchy",
        420,
        448,
        [
            (
                "spatial locality",
                "The tendency of a program to reference memory addresses near "
                "those it has referenced recently.",
                "Data used together is stored together. A program with good "
                "spatial locality references memory addresses close to those it "
                "just touched, so the cache line already fetched is likely to "
                "hold the next value it needs.",
            ),
            (
                "temporal locality",
                "The tendency of a program to reference the same memory address "
                "repeatedly within a short interval.",
                "A variable read inside a tight loop is read again on the next "
                "iteration. Temporal locality is what makes caching a value "
                "worthwhile at all.",
            ),
        ],
        [
            (
                "definition",
                "What is spatial locality?",
                "Referencing memory addresses near those referenced recently.",
                "spatial locality",
            ),
            (
                "recall",
                "Which kind of locality does a tight loop re-reading one "
                "variable exhibit?",
                "Temporal locality.",
                "temporal locality",
            ),
            (
                "application",
                "Why does iterating a 2D array row-major beat column-major in C?",
                "Row-major matches the memory layout, so each cache line "
                "fetched supplies several of the next values -- good spatial "
                "locality.",
                "spatial locality",
            ),
        ],
    ),
]

_PRIMARY_WAYPOINTS = [
    (
        0,
        "Why Performance Matters",
        1,
        18,
        [
            (
                "latency",
                "The time taken to complete a single operation, end to end.",
                "Latency is how long one operation takes. It is the number a "
                "user feels, and it does not improve merely because the system "
                "handles more work per second.",
            ),
            (
                "throughput",
                "The number of operations completed per unit of time.",
                "Throughput counts operations per second. A system can raise "
                "throughput and worsen latency at the same time by batching, "
                "which is why the two must be measured separately.",
            ),
            (
                "Amdahl's law",
                "The speedup of a program from optimising one part is limited "
                "by the fraction of total time that part occupies.",
                "If a routine accounts for a fifth of runtime, making it "
                "infinitely fast still leaves four fifths. Amdahl's law is the "
                "arithmetic that stops you optimising the wrong thing.",
            ),
        ],
        [
            (
                "definition",
                "What is latency?",
                "The end-to-end time for a single operation.",
                "latency",
            ),
            (
                "definition",
                "What is throughput?",
                "Operations completed per unit of time.",
                "throughput",
            ),
            (
                "application",
                "A routine takes 20% of runtime. What is the best possible "
                "whole-program speedup from optimising it alone?",
                "1.25x -- the other 80% is untouched.",
                "Amdahl's law",
            ),
        ],
    ),
    (
        1,
        "CPU Cache",
        41,
        58,
        [
            (
                "cache line",
                "The fixed-size block, typically 64 bytes, that the processor "
                "transfers between memory and cache.",
                "When the processor needs a value it does not fetch a single "
                "byte. It fetches an entire cache line -- typically 64 bytes -- "
                "and this single fact explains more performance mysteries than "
                "any other detail of the memory system.",
            ),
            (
                "cache miss",
                "A memory reference that is not present in cache and must be "
                "served from a slower level of the hierarchy.",
                "A cache miss costs on the order of a hundred cycles. The "
                "processor is not slow; it is waiting.",
            ),
            (
                "prefetching",
                "Speculatively loading data into cache before it is referenced.",
                "The hardware prefetcher recognises a stride and fetches ahead. "
                "Predictable access patterns are fast partly because they are "
                "predictable.",
            ),
        ],
        [
            (
                "definition",
                "How large is a typical cache line?",
                "64 bytes.",
                "cache line",
            ),
            (
                "recall",
                "Roughly what does a main-memory cache miss cost?",
                "On the order of a hundred cycles.",
                "cache miss",
            ),
            (
                "application",
                "Why does a predictable stride outperform random access even "
                "when both touch the same number of bytes?",
                "The hardware prefetcher can recognise the stride and load "
                "ahead, hiding the miss latency.",
                "prefetching",
            ),
        ],
    ),
    (
        2,
        "Sharing Data Between Threads",
        102,
        131,
        [
            (
                "false sharing",
                "The performance loss when two threads write to distinct "
                "addresses that happen to occupy the same cache line.",
                "Two threads write to neighbouring addresses and never share a "
                "single value between them. The hardware does not know that. It "
                "sees two cores writing one cache line and bounces ownership "
                "between them on every write.",
            ),
            (
                "memory barrier",
                "An instruction constraining the order in which memory "
                "operations become visible to other threads.",
                "A barrier does not slow memory down. It forbids a reordering "
                "the processor would otherwise be free to perform.",
            ),
            (
                "atomic operation",
                "An operation that completes indivisibly with respect to other "
                "threads.",
                "An atomic increment cannot be observed half-done. That "
                "guarantee is not free -- it costs a round trip to whichever "
                "core currently owns the line.",
            ),
        ],
        [
            (
                "definition",
                "What is false sharing?",
                "Two threads writing distinct addresses on the same cache line, "
                "causing the line to bounce between cores.",
                "false sharing",
            ),
            (
                "application",
                "Two threads each increment their own counter and the program "
                "is slower than one thread. Why?",
                "The counters share a cache line, so every write invalidates "
                "the other core's copy -- false sharing.",
                "false sharing",
            ),
            (
                "recall",
                "What does a memory barrier constrain?",
                "The order in which memory operations become visible to other "
                "threads.",
                "memory barrier",
            ),
        ],
    ),
]


def _work_id(conn: psycopg.Connection, title: str) -> UUID:
    with conn.cursor() as cur:
        cur.execute("select id from works where title = %s", (title,))
        row = cur.fetchone()
    if row is None:
        raise LookupError(
            f"No works row titled {title!r}. Run `kb seed` first to load the "
            "catalogue from pipeline/fixtures/bookShelf.ts."
        )
    return row[0]


def _clear_demo_generation(conn: psycopg.Connection) -> None:
    """Remove only what a previous demo seed wrote.

    Concepts are keyed on resolution_version, documents on a demo:// source_uri.
    Real extracted rows carry neither and survive.

    ORDER MATTERS, and the obvious order is wrong. concepts.first_taught_chunk_id
    references chunks with NO ACTION, so deleting documents first cascades to
    chunks and fails on that reference. Concepts must go first; deleting them
    cascades to concept_aliases, concept_edges, concept_teachings,
    stage_concepts, flashcard_concepts, concept_embeddings and concept_mastery.
    Deleting documents then cascades to sections, chunks, stages, stage_prereqs
    and flashcards.
    """
    with conn.cursor() as cur:
        cur.execute(
            "delete from concepts where resolution_version = %s",
            (DEMO_RESOLUTION_VERSION,),
        )
        cur.execute("delete from documents where source_uri like 'demo://%'")


def _seed_trail(
    conn: psycopg.Connection, work_id: UUID, slug: str, waypoints: list
) -> tuple[dict[int, UUID], dict[str, UUID], int, int]:
    """Write one work's document, chunks, concepts, stages and cards.

    Returns (stage_id by ordinal, concept_id by name, concept count, card count).
    """
    stage_ids: dict[int, UUID] = {}
    concept_ids: dict[str, UUID] = {}
    concept_count = 0
    card_count = 0

    with conn.cursor() as cur:
        cur.execute(
            "insert into documents (work_id, kind, source_uri, content_hash, "
            "parser_version) values (%s, 'markdown', %s, %s, 'demo') returning id",
            (work_id, f"demo://{slug}", f"demo-{slug}"),
        )
        document_id = cur.fetchone()[0]

        chunk_ordinal = 0
        for ordinal, title, page_start, page_end, concepts, cards in waypoints:
            cur.execute(
                "insert into sections (document_id, parent_id, ordinal, depth, "
                "title, origin) values (%s, null, %s, 0, %s, 'canonical') "
                "returning id",
                (document_id, ordinal, title),
            )
            section_id = cur.fetchone()[0]

            chunk_start = chunk_ordinal
            for name, definition, excerpt in concepts:
                cur.execute(
                    "insert into chunks (document_id, section_id, ordinal, text, "
                    "content_hash, token_count, char_start, char_end, page_start, "
                    "page_end, strategy) "
                    "values (%s, %s, %s, %s, %s, %s, 0, %s, %s, %s, "
                    "'canonical_section') returning id",
                    (
                        document_id,
                        section_id,
                        chunk_ordinal,
                        excerpt,
                        f"demo-{slug}-{chunk_ordinal}",
                        max(1, len(excerpt) // 4),
                        len(excerpt),
                        page_start,
                        page_end,
                    ),
                )
                chunk_id = cur.fetchone()[0]

                cur.execute(
                    "insert into concepts (canonical_name, definition, "
                    "first_taught_chunk_id, resolution_version) "
                    "values (%s, %s, %s, %s) returning id",
                    (name, definition, chunk_id, DEMO_RESOLUTION_VERSION),
                )
                concept_ids[name] = cur.fetchone()[0]
                concept_count += 1

                cur.execute(
                    "insert into concept_teachings (concept_id, chunk_id, role, "
                    "quality, cost_tokens) values (%s, %s, 'introduces', 0.8, %s)",
                    (concept_ids[name], chunk_id, max(1, len(excerpt) // 4)),
                )
                chunk_ordinal += 1

            cur.execute(
                "insert into stages (document_id, section_id, ordinal, title, "
                "chunk_start, chunk_end, page_start, page_end) "
                "values (%s, %s, %s, %s, %s, %s, %s, %s) returning id",
                (
                    document_id,
                    section_id,
                    ordinal,
                    title,
                    chunk_start,
                    chunk_ordinal - 1,
                    page_start,
                    page_end,
                ),
            )
            stage_ids[ordinal] = cur.fetchone()[0]

            for name, _definition, _excerpt in concepts:
                cur.execute(
                    "insert into stage_concepts (stage_id, concept_id) "
                    "values (%s, %s)",
                    (stage_ids[ordinal], concept_ids[name]),
                )

            # Cards attach to the chunk that first teaches their concept, which
            # is what gives a card a real citation rather than a synthetic one.
            for kind, question, answer, concept_name in cards:
                cur.execute(
                    "select first_taught_chunk_id from concepts where id = %s",
                    (concept_ids[concept_name],),
                )
                card_chunk_id = cur.fetchone()[0]
                cur.execute(
                    "insert into flashcards (chunk_id, kind, question, answer, "
                    "model, prompt_version) values (%s, %s, %s, %s, %s, %s) "
                    "returning id",
                    (
                        card_chunk_id,
                        kind,
                        question,
                        answer,
                        DEMO_MODEL,
                        DEMO_PROMPT_VERSION,
                    ),
                )
                card_id = cur.fetchone()[0]
                cur.execute(
                    "insert into flashcard_concepts (flashcard_id, concept_id) "
                    "values (%s, %s)",
                    (card_id, concept_ids[concept_name]),
                )
                card_count += 1

            # Within-trail spine: each waypoint requires the one before it.
            if ordinal > 0:
                cur.execute(
                    "insert into stage_prereqs (stage_id, prerequisite_stage_id) "
                    "values (%s, %s)",
                    (stage_ids[ordinal], stage_ids[ordinal - 1]),
                )

    return stage_ids, concept_ids, concept_count, card_count


def seed_demo_graph(conn: psycopg.Connection) -> SeedGraphResult:
    """Write the demo graph. Idempotent -- replaces the demo generation."""
    _clear_demo_generation(conn)

    prereq_work = _work_id(conn, PREREQUISITE_WORK)
    primary_work = _work_id(conn, PRIMARY_WORK)

    prereq_stages, prereq_concepts, prereq_n, prereq_cards = _seed_trail(
        conn, prereq_work, "computer-systems", _PREREQUISITE_WAYPOINTS
    )
    primary_stages, primary_concepts, primary_n, primary_cards = _seed_trail(
        conn, primary_work, "efficient-programs", _PRIMARY_WAYPOINTS
    )

    with conn.cursor() as cur:
        # THE DETOUR. Sharing Data Between Threads (waypoint 3 of the primary
        # trail) requires The Memory Hierarchy from the other work, because
        # false sharing is a spatial-locality phenomenon. This single row is
        # what makes the off-trail spur real, and it is the only cross-work
        # prerequisite in the fixture -- test_there_is_exactly_one_cross_work
        # _prerequisite asserts that.
        cur.execute(
            "insert into stage_prereqs (stage_id, prerequisite_stage_id) "
            "values (%s, %s)",
            (primary_stages[2], prereq_stages[0]),
        )

        # The concept-level edge the stage prerequisite is derived from. Stage 9
        # of the real pipeline derives stage_prereqs from these; the fixture
        # writes both so the shapes match.
        cur.execute(
            "insert into concept_edges (prerequisite_id, dependent_id, "
            "confidence, source) values (%s, %s, 0.95, 'manual')",
            (prereq_concepts["spatial locality"], primary_concepts["false sharing"]),
        )

    return SeedGraphResult(
        works=2,
        stages=len(prereq_stages) + len(primary_stages),
        concepts=prereq_n + primary_n,
        flashcards=prereq_cards + primary_cards,
    )
