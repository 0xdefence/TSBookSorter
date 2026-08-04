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
