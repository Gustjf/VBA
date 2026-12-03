#!/usr/bin/env python3
"""Make a PDF of screenshots only, one screen per page, to flip through. No text is added.

    python tools/make_screenshots_pdf.py

Takes fresh pictures of the built app in the order a person meets the screens and writes
output/Prompt Helper/prompt-helper-screenshots.pdf (two folders up, in the repo's output tree).
Needs playwright, like tools/test.py. Run it again after the screens change.
"""
import base64
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "Doosan-Bobcat-Prompt-Helper.html").as_uri()
OUT = ROOT.parent.parent / "output" / "Prompt Helper" / "prompt-helper-screenshots.pdf"
W, H = 1366, 700


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit("playwright is not installed (see the top of tools/test.py). No PDF was made.")
    shots = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
        pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()

        def shot():
            pg.evaluate("document.activeElement && document.activeElement.blur()")
            pg.mouse.move(2, 2); pg.wait_for_timeout(900); shots.append(pg.screenshot())

        def nxt(): pg.click("#next"); pg.wait_for_timeout(600)

        shot()                                                            # 1 pick a job
        pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(600); shot()   # 2 presentation, empty
        pg.fill("#q_topic", "Growth options for the dealer network"); pg.fill("#q_audience", "The leadership team, about 8 people")
        pg.fill("#q_goal", "Approve funding for one option"); shot()      # 3 presentation, answered
        nxt(); shot()                                                     # 4 the prompt and the steps
        pg.click("#copy"); pg.wait_for_timeout(300); shot()               # 5 copied
        pg.click("#back"); pg.wait_for_timeout(600); pg.click('.more .btn'); pg.wait_for_timeout(600); shot()   # 6 more options
        for k, v in (("tone", "blunt"), ("shape", "table"), ("end", "next")):
            pg.click('.seg[data-pref="%s"] button[data-v="%s"]' % (k, v))
        shot()                                                            # 7 more options, changed
        pg.click("#puReset"); pg.wait_for_timeout(500); nxt(); pg.click("#back"); pg.wait_for_timeout(600)
        pg.click('.job[data-job="swi"]'); pg.wait_for_timeout(600)
        pg.fill("#q_subject", "Submitting a budget request"); pg.fill("#q_critical", "Choosing the cost center"); shot()   # 8 guide
        pg.click("#back"); pg.wait_for_timeout(600); pg.click('.job[data-job="test"]'); pg.wait_for_timeout(600)
        pg.fill("#q_plan", "My pricing proposal"); pg.fill("#q_who", "The CFO and the head of sales"); pg.fill("#q_want", "$1.2M for a three-month pilot"); shot()   # 9 pressure-test
        nxt(); shot()                                                     # 10 its prompt
        pg.close()
        html = "<style>@page{size:%dpx %dpx;margin:0}body{margin:0}img{display:block;width:%dpx;height:%dpx;break-after:page}img:last-child{break-after:auto}</style>" % (W, H, W, H)
        html += "".join('<img src="data:image/png;base64,%s">' % base64.b64encode(s).decode() for s in shots)
        doc = b.new_page(); doc.set_content(html); doc.wait_for_timeout(500)
        OUT.parent.mkdir(parents=True, exist_ok=True)
        doc.pdf(path=str(OUT), width="%dpx" % W, height="%dpx" % H, print_background=True)
        b.close()
    print("wrote %s (%d pages, %d KB)" % (OUT, len(shots), OUT.stat().st_size // 1024))


if __name__ == "__main__":
    sys.exit(main())
