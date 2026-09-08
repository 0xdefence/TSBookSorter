"""Build a minimal, valid EPUB 2 with a three-chapter NCX table of contents."""

import uuid
import zipfile
from pathlib import Path

CHAPTERS = [
    ("Introduction", "Why performance matters before anything else."),
    ("CPU Cache", "Cache lines are sixty-four bytes on most modern hardware."),
    ("Concurrency", "Threads share memory and that is the whole problem."),
]

_CONTAINER = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""


def _chapter_xhtml(title: str, body: str) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml"><head>'
        f"<title>{title}</title></head>"
        f"<body><h1>{title}</h1><p>{body}</p></body></html>"
    )


def _content_opf(book_id: str) -> str:
    items = "\n".join(
        f'    <item id="ch{i}" href="ch{i}.xhtml" media-type="application/xhtml+xml"/>'
        for i in range(len(CHAPTERS))
    )
    spine = "\n".join(f'    <itemref idref="ch{i}"/>' for i in range(len(CHAPTERS)))
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Test Book</dc:title>
    <dc:creator>Test Author</dc:creator>
    <dc:identifier id="bookid">{book_id}</dc:identifier>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
{items}
  </manifest>
  <spine toc="ncx">
{spine}
  </spine>
</package>
"""


def _toc_ncx(book_id: str) -> str:
    points = "\n".join(
        f'    <navPoint id="np{i}" playOrder="{i + 1}">'
        f"<navLabel><text>{title}</text></navLabel>"
        f'<content src="ch{i}.xhtml"/></navPoint>'
        for i, (title, _) in enumerate(CHAPTERS)
    )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="{book_id}"/></head>
  <docTitle><text>Test Book</text></docTitle>
  <navMap>
{points}
  </navMap>
</ncx>
"""


def write_epub(path: Path) -> Path:
    """Write a minimal EPUB to `path` and return it.

    Each call embeds a fresh UUID as the book's dc:identifier so that two
    otherwise-identical calls produce distinct raw bytes (and therefore
    distinct `content_hash` values, since document identity is the hash of
    the raw source bytes -- see `kb.hashing`). Without this, every call
    produced byte-identical zip content (chapter text is fixed and DOS zip
    timestamps only carry 2-second resolution), so tests that actually
    commit an ingested document -- as `kb.cli.ingest_source` does -- would
    collide with each other's rows across tests and across repeated test
    runs, since content-addressed ingestion treats identical content as
    already-ingested.
    """
    book_id = f"urn:uuid:{uuid.uuid4()}"
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w") as zf:
        # The mimetype entry must be first and stored uncompressed.
        zf.writestr(
            zipfile.ZipInfo("mimetype"),
            "application/epub+zip",
            compress_type=zipfile.ZIP_STORED,
        )
        zf.writestr("META-INF/container.xml", _CONTAINER)
        zf.writestr("OEBPS/content.opf", _content_opf(book_id))
        zf.writestr("OEBPS/toc.ncx", _toc_ncx(book_id))
        for i, (title, body) in enumerate(CHAPTERS):
            zf.writestr(f"OEBPS/ch{i}.xhtml", _chapter_xhtml(title, body))
    return path
