#!/usr/bin/env python3
"""Refresh the five slide pictures the job cards show. Run only after tools/make_template.py changed the template.

    python tools/make_thumbs.py       then: python tools/build.py

Needs: the python-pptx and Pillow packages, and LibreOffice (soffice) and pdftoppm on the PATH.
On a PC without those, skip this step: the old pictures stay, and the app still works. Tell the owner.

Writes src/assets/thumb1.webp, thumb10.webp, thumb11.webp  pictures of sample slides 1, 10 and 11 as they are
       src/assets/thumb4.webp, thumb5.webp                 Three Points and the Scorecard (sample slides 4 and 5) filled with
                                                            example words, because the blank samples look empty on a card
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "template" / "Doosan-Bobcat-Template.pptx"
ASSETS = ROOT / "src" / "assets"


def render(pptx, folder):
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(folder), str(pptx)], check=True, capture_output=True)
    subprocess.run(["pdftoppm", "-r", "48", "-png", str(folder / (pptx.stem + ".pdf")), str(folder / pptx.stem)], check=True)
    return sorted(folder.glob(pptx.stem + "-*.png"))


def main():
    for tool in ("soffice", "pdftoppm"):
        if not shutil.which(tool):
            raise SystemExit("%s is not installed, so the pictures were NOT refreshed. The old ones stay." % tool)
    try:
        from PIL import Image
        from pptx import Presentation
    except ImportError:
        raise SystemExit("this tool needs two packages. Install them with: pip install python-pptx Pillow\nThe pictures were NOT refreshed. The old ones stay.")

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        pages = render(TEMPLATE, tmp)
        for n in (1, 10, 11):
            Image.open(pages[n - 1]).convert("RGB").save(ASSETS / ("thumb%d.webp" % n), "WEBP", quality=82, method=6)

        prs = Presentation(str(TEMPLATE))
        three, score = prs.slides[3], prs.slides[4]            # sample slides 4 (Three Points) and 5 (Scorecard)
        three.shapes.title.text = "Three reasons the dealer plan wins"
        values = {10: "Lower cost", 11: "Faster start", 12: "Less risk", 20: "It reuses sites we already own.",
                  21: "The first region opens in one quarter.", 22: "We can stop after the pilot."}
        for ph in three.placeholders:
            if "BODY" in str(ph.placeholder_format.type) and ph.placeholder_format.idx in values: ph.text = values[ph.placeholder_format.idx]
        score.shapes.title.text = "Orders are below plan after three quarters"
        rows = [["Units ordered", "4,480", "4,120", "\u22128%", "4,310", "Behind plan"], ["Revenue, $ million", "212", "204", "\u22124%", "198", "Behind plan"],
                ["Average price, $ thousand", "47.3", "49.5", "+5%", "45.9", "Ahead of plan"], ["Dealer stock, days", "75", "74", "\u22121%", "82", "As planned"]]
        table = next(sh.table for sh in score.shapes if sh.has_table)
        for r, row in enumerate(rows, 1):
            for c, val in enumerate(row):
                table.cell(r, c).text_frame.paragraphs[0].runs[-1].text = val          # the last run: a status cell starts with its dot
        for ph in score.placeholders:
            if ph.placeholder_format.idx == 40: ph.text = "Source: sales report, September, page 2 (example)"
        example = tmp / "example.pptx"; prs.save(str(example))
        pages = render(example, tmp)
        for n in (4, 5):
            Image.open(pages[n - 1]).convert("RGB").save(ASSETS / ("thumb%d.webp" % n), "WEBP", quality=82, method=6)
    print("refreshed src/assets/thumb1, 4, 5, 10, 11 .webp. Now run: python tools/build.py")


if __name__ == "__main__":
    sys.exit(main())
