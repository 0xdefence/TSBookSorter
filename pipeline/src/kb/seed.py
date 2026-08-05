"""Seed the works catalogue from the existing TypeScript fixture.

bookShelf.ts is a plain array literal, so it is parsed with regular expressions
rather than executed. Shelling out to Node would couple the Python pipeline to
the TypeScript toolchain for no benefit.
"""

import re
from pathlib import Path

import psycopg
from pydantic import BaseModel

_ENTRY = re.compile(r"\{(.*?)\}", re.DOTALL)
_STRING_FIELD = re.compile(r"(\w+):\s*'((?:[^'\\]|\\.)*)'")
_ARRAY_FIELD = re.compile(r"(\w+):\s*\[(.*?)\]", re.DOTALL)
_NUMBER_FIELD = re.compile(r"(\w+):\s*(\d+)")
_ARRAY_ITEM = re.compile(r"'((?:[^'\\]|\\.)*)'")


class SeedWork(BaseModel):
    title: str
    authors: list[str]
    subjects: list[str]
    stated_difficulty: str
    summary: str
    page_count: int


def _unescape(value: str) -> str:
    return value.replace("\\'", "'").replace("\\\\", "\\")


def load_bookshelf(path: Path) -> list[SeedWork]:
    source = path.read_text(encoding="utf-8")
    works: list[SeedWork] = []

    for entry in _ENTRY.finditer(source):
        block = entry.group(1)

        arrays = {
            name: [_unescape(m) for m in _ARRAY_ITEM.findall(body)]
            for name, body in _ARRAY_FIELD.findall(block)
        }
        # Strip array bodies so their quoted items do not leak into string fields.
        scalar_block = _ARRAY_FIELD.sub("", block)
        strings = {
            name: _unescape(value) for name, value in _STRING_FIELD.findall(scalar_block)
        }
        numbers = {name: int(value) for name, value in _NUMBER_FIELD.findall(scalar_block)}

        if "bookTitle" not in strings:
            continue

        works.append(
            SeedWork(
                title=strings["bookTitle"],
                authors=arrays.get("authorName", []),
                subjects=arrays.get("subject", []),
                stated_difficulty=strings.get("difficulty", "intermediate"),
                summary=strings.get("summary", ""),
                page_count=numbers.get("pageCount", 0),
            )
        )

    return works


def seed_works(conn: psycopg.Connection, works: list[SeedWork]) -> int:
    """Insert any work not already present, matched on title. Returns rows inserted."""
    inserted = 0
    with conn.cursor() as cur:
        for work in works:
            cur.execute("select 1 from works where title = %s", (work.title,))
            if cur.fetchone() is not None:
                continue
            cur.execute(
                "insert into works (kind, title, authors, subjects, stated_difficulty, "
                "summary, page_count) values ('book', %s, %s, %s, %s, %s, %s)",
                (
                    work.title,
                    work.authors,
                    work.subjects,
                    work.stated_difficulty,
                    work.summary,
                    work.page_count,
                ),
            )
            inserted += 1
    return inserted
