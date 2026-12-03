#!/usr/bin/env python3
"""Save a picture of every screen, so an AI (or the owner) can look at the app without clicking through it.

    python tools/screens.py

Writes dist/screens/<size>-<screen>.png for a laptop window (1536 x 730) and a half-screen window (768 x 730):
the three screens for a presentation (licence "Not sure", then Premium), plus More options with several choices set.
Each picture shows what is visible without scrolling, as a person first sees the screen.
Needs playwright, like tools/test.py. Look at the pictures after any change to layout or wording:
tools/test.py cannot judge whether a screen looks right.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "Doosan-Bobcat-Prompt-Helper.html").as_uri()
OUT = ROOT / "dist" / "screens"
SIZES = {"laptop": (1536, 730), "half": (768, 730)}


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit("playwright is not installed (see the top of tools/test.py). No pictures were made.")
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, (w, h) in SIZES.items():
            pg = b.new_page(viewport={"width": w, "height": h})
            pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()

            def shot(label):
                pg.mouse.move(2, 2); pg.wait_for_timeout(900)
                pg.screenshot(path=str(OUT / ("%s-%s.png" % (name, label))))

            shot("1-job")
            pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(600)
            pg.fill("#q_topic", "Growth options for the dealer network"); pg.fill("#q_audience", "The leadership team")
            shot("2-details")
            pg.click('.more .btn'); shot("2-more-options")
            for k, v in (("tone", "blunt"), ("shape", "table"), ("end", "next")):
                pg.click('.seg[data-pref="%s"] button[data-v="%s"]' % (k, v))
            shot("2-more-options-set")
            pg.click("#puReset"); pg.wait_for_timeout(500); pg.click("#next"); pg.wait_for_timeout(600)
            pg.click("#next"); shot("3-prompt")
            pg.click("#back"); pg.wait_for_timeout(600); pg.click('.seg[data-seg="tier"] button[data-v="premium"]'); pg.wait_for_timeout(300)
            pg.click("#next"); shot("3-prompt-premium")
            pg.close()
        b.close()
    print("wrote %d pictures to dist/screens/" % len(list(OUT.glob("*.png"))))


if __name__ == "__main__":
    sys.exit(main())
