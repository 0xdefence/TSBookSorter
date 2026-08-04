"""Build small PDFs for parser tests using reportlab."""

from pathlib import Path

from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas

PAGES = [
    "Performance matters before anything else in systems programming.",
    "Cache lines are sixty-four bytes on most modern hardware.",
]


def write_text_pdf(path: Path) -> Path:
    """A two-page PDF with real extractable text."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for line in PAGES:
        pdf.drawString(72, 720, line)
        pdf.showPage()
    pdf.save()
    return path


def write_scanned_pdf(path: Path) -> Path:
    """A two-page PDF with almost no extractable text, mimicking a scan."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for number in ("1", "2"):
        pdf.drawString(300, 40, number)  # page number only
        pdf.showPage()
    pdf.save()
    return path


OUTLINE_CHAPTERS = ["Introduction", "CPU Cache", "Concurrency"]


def write_outlined_pdf(path: Path) -> Path:
    """A three-page PDF with a real outline — one bookmark per page.

    This is the shape a real book takes, and it is the only fixture that
    exercises the canonical-section path in parse_pdf.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=LETTER)
    for index, title in enumerate(OUTLINE_CHAPTERS):
        key = f"ch{index}"
        pdf.bookmarkPage(key)
        pdf.addOutlineEntry(title, key, level=0)
        pdf.drawString(72, 720, f"{title}. Body text for chapter {index}.")
        pdf.drawString(
            72,
            700,
            "This chapter explores the underlying mechanisms in enough "
            "written detail to resemble a real book page rather than a caption,",
        )
        pdf.drawString(
            72,
            680,
            "so it comfortably clears the scanned-PDF extractable-text threshold.",
        )
        pdf.showPage()
    pdf.save()
    return path
