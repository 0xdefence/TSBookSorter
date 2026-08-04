"""The contract every parser satisfies. Parsers know nothing about the database."""

from typing import Literal

from pydantic import BaseModel, Field

SourceKind = Literal["epub", "pdf", "markdown", "html"]
SectionOrigin = Literal["canonical", "synthetic"]


class ParseError(Exception):
    """Raised when a source cannot be parsed into usable text."""


class ParsedSection(BaseModel):
    title: str
    depth: int
    ordinal: int
    char_start: int
    char_end: int
    origin: SectionOrigin = "canonical"
    parent_ordinal: int | None = None


class ParsedDocument(BaseModel):
    kind: SourceKind
    source_uri: str
    content_hash: str
    title: str | None = None
    authors: list[str] = Field(default_factory=list)
    text: str
    sections: list[ParsedSection] = Field(default_factory=list)
    page_breaks: list[int] = Field(default_factory=list)
