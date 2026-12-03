#!/usr/bin/env python3
"""Make a PDF that shows all the templates: first the kinds of slide they share, then each template with its purpose,
what makes the app hand it out, and its slides in order.

    python tools/make_templates_pdf.py

Writes output/Prompt Helper/prompt-helper-templates.pdf (two folders up, in the repo's output tree).
Needs LibreOffice (soffice) and pdftoppm to draw the slides, Pillow, and playwright to write the PDF.
Run it again after tools/make_variants.py changed the templates.
"""
import base64
import io
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VAR = ROOT / "template" / "variants"
OUT = ROOT.parent.parent / "output" / "Prompt Helper" / "prompt-helper-templates.pdf"
SPEC = json.loads((ROOT / "src" / "variants.json").read_text(encoding="utf-8"))
VERSION = (ROOT / "VERSION").read_text().strip()

KIND = {   # purpose button in the app, and what the template is for
    "A recommendation": ("Recommend", "Get a decision on one recommended option."),
    "Findings from analysis": ("Share findings", "Share what an analysis found and what it means."),
    "An update": ("Give an update", "Report progress, risks and what comes next."),
    "A plan": ("Present a plan", "Lay out a plan and get what is needed to start."),
    "A business case": ("Business case", "Ask for money or people, and show what the request returns."),
    "A market view": ("Market view", "Show how the market or a competitor moved, and what it means."),
    "A business review": ("Business review", "Report monthly or quarterly results against the plan."),
}
TIME = {   # time button in the app, and what that changes
    "One page": ("One page", "One slide for a leader to read: the message, three blocks, a small table and what is needed. No cover."),
    "5 minutes": ("5 minutes", "Only the four slides that matter most."),
    "15 minutes": ("15 minutes", "The full story."),
    "30 minutes": ("30 minutes", "The full story in three named parts, with more depth."),
    "It is read, not presented": ("Read only", "The same slides as 15 minutes. Each note asks for the detail behind the slide, because nobody presents it."),
}
COMMON = [   # (title, template, the layout to show from it, what it is for)
    ("Cover", "recommendation-15", "Cover", "Opens every template. Title, subtitle, audience, and why the presentation exists."),
    ("Statement", "recommendation-15", "Statement", "One big sentence and one supporting line. The first slide after the cover; also used where one number carries the point."),
    ("Scorecard", "update-15", "Scorecard", "A table: measure, plan, actual, against plan, last year, status. One to six rows."),
    ("Three Points", "recommendation-15", "Three Points", "Two or three columns. The labels change with the slide: Reason, Risk, Finding, Problem, Action or Meaning."),
    ("Compare Options, with a choice", "recommendation-15", "Compare Options", "A table with the chosen column marked. Recommendations and plans."),
    ("Compare Options, no choice", "findings-15", "Compare Options", "Equal columns and no RECOMMENDED mark."),
    ("Steps", "recommendation-15", "Steps", "A table of steps in order: owner, date and what happens (a plan), data or source (an analysis method), or screen or tool (a guide)."),
    ("Chart", "findings-15", "Chart", "A marked place for a chart pasted from Excel, and what the chart shows."),
    ("Cost and Return", "plan-30", "Cost and Return", "Money and people by year, what is asked for, and when the money is back."),
    ("One Page", "review-page", "One Page", "The whole story on one slide: the message as the headline, three blocks, a small table and one blue band. The length \"One page\" only."),
    ("Next Steps", "recommendation-15", "Next Steps", "The last slide of a presentation: what is asked for in a blue band, and one to four next steps with owners and dates."),
    ("Section", "recommendation-30", "Section", "Opens each of the three parts. 30-minute templates only."),
    ("Annotated Picture", "guide", "Annotated Picture", "A large picture with numbered circles and what each circle means. Guide only."),
    ("Table of cases", "guide", "Compare Options", "\"If this happens\" on the left, \"Do this\" on the right. Guide only."),
    ("Key Step", "guide", "Key Step", "The step that causes the most mistakes, as four short commands. Always the last slide of the guide."),
]
CSS = """
@page{size:A4 landscape;margin:11mm 12mm 10mm}
*{box-sizing:border-box}
body{margin:0;font-family:"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;color:#2B3748;font-size:10pt;line-height:1.4}
h1{font-size:24pt;line-height:1.1;color:#0F1B2D;margin:0 0 3mm;letter-spacing:-.02em}
h2{font-size:15pt;color:#0F1B2D;margin:0 0 1mm;letter-spacing:-.01em}
h2 i{font-style:normal;display:inline-grid;place-items:center;width:8mm;height:8mm;border-radius:50%;background:#005EB8;color:#fff;font-size:11pt;margin-right:2.5mm;vertical-align:1px}
p{margin:0 0 2mm}b{color:#0F1B2D}
.eyebrow{font-size:8.5pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#005EB8;margin-bottom:2mm}
.lead{font-size:12pt;color:#3B4759;max-width:230mm}
.page{break-after:page}.page:last-child{break-after:auto}
.grid{display:grid;grid-template-columns:repeat(8,1fr);gap:6mm 3.5mm;margin-top:6mm}
.item{break-inside:avoid}
.item img,.strip img{width:100%;display:block;border:1px solid #CBD5E1;border-radius:3px}
.item b{display:block;margin:1.5mm 0 .5mm;font-size:9.6pt}
.item span{font-size:8.2pt;color:#5A6678;display:block;line-height:1.35}
.item em{font-style:normal;color:#005EB8;font-weight:600}
.tpl{break-inside:avoid;margin-bottom:6mm}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:1mm 8mm;margin:1.5mm 0 2.5mm;font-size:9.6pt}
.meta div{padding-left:3mm;border-left:2px solid #EAF2FB}
.meta small{display:block;font-size:7.8pt;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#5A6678}
.strip{display:grid;grid-template-columns:repeat(7,1fr);gap:2.5mm 2mm}   /* seven across: a 15-minute template is one row */
.strip figure{margin:0}
.strip figcaption{font-size:7.4pt;color:#5A6678;margin-top:.8mm;line-height:1.25}
.strip figcaption b{color:#0F1B2D}
table{border-collapse:collapse;width:100%;margin-top:4mm;font-size:9.4pt}
th,td{text-align:left;padding:1.6mm 2.5mm;border-bottom:1px solid #E2E8F0;vertical-align:top}
th{font-size:8pt;letter-spacing:.08em;text-transform:uppercase;color:#5A6678}
td.n{font-weight:700;color:#005EB8;width:8mm}
.foot{margin-top:4mm;font-size:8pt;color:#8A95A5}
"""


def draw(tmp):
    """Every slide of every template as a small picture: {template: [jpeg bytes, ...]}."""
    from PIL import Image
    for tool in ("soffice", "pdftoppm"):
        if not shutil.which(tool): raise SystemExit("this tool needs %s to draw the slides. No PDF was made." % tool)
    files = sorted(VAR.glob("*.pptx"))
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(tmp)] + [str(f) for f in files],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=900)
    shots = {}
    for f in files:
        subprocess.run(["pdftoppm", "-r", "58", "-png", str(tmp / (f.stem + ".pdf")), str(tmp / f.stem)], check=True, stderr=subprocess.DEVNULL)
        pages = sorted(tmp.glob(f.stem + "-*.png"), key=lambda p: int(p.stem.rsplit("-", 1)[1]))
        shots[f.stem] = []
        for pg in pages:
            buf = io.BytesIO(); Image.open(pg).convert("RGB").save(buf, "JPEG", quality=82, optimize=True); shots[f.stem].append(buf.getvalue())
    return shots


def img(data): return '<img src="data:image/jpeg;base64,%s">' % base64.b64encode(data).decode()


def used(layout_test):
    """In how many of the templates a kind of slide appears."""
    n = 0
    for kind, k in SPEC["deck"].items():
        for time in SPEC["times"]:
            if layout_test([k["parts"][p] for p in k[time]], False): n += 1
    if layout_test(SPEC["guide"]["slides"], True): n += 1
    return n


def html(shots):
    def has(layout, extra=None):
        return lambda parts, guide: any(p[0] == layout and (extra is None or extra(p, guide)) for p in parts)
    N = sum(len(SPEC["times"]) for _ in SPEC["deck"]) + 1
    count = {
        "Cover": N - len(SPEC["deck"]), "Statement": used(has("Statement")), "Scorecard": used(has("Scorecard")), "Three Points": used(has("Three Points")),
        "Compare Options, with a choice": used(has("Compare Options", lambda p, g: not g and (len(p) < 3 or p[2] != "no choice"))),
        "Compare Options, no choice": used(has("Compare Options", lambda p, g: not g and len(p) > 2 and p[2] == "no choice")),
        "Steps": used(has("Steps")), "Next Steps": used(has("Next Steps")), "Section": used(has("Section")),
        "Chart": used(has("Chart")), "Cost and Return": used(has("Cost and Return")), "One Page": used(has("One Page")),
        "Annotated Picture": 1, "Table of cases": 1, "Key Step": 1,
    }
    def shot(tpl, layout):      # the picture of the first slide on that layout in that template
        if tpl == SPEC["guide"]["file"]: lays = ["Cover"] + [p[0] for p in SPEC["guide"]["slides"]]
        else:
            k = next(k for k in SPEC["deck"].values() if tpl.startswith(k["file"] + "-")); short = tpl[len(k["file"]) + 1:]
            time = next(t_ for t_, s in SPEC["times"].items() if s == short); lays = ([] if short == "page" else ["Cover"]) + [k["parts"][p][0] for p in k[time]]
        return shots[tpl][lays.index(layout)]
    out = ['<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Prompt Helper templates</title><style>%s</style></head><body>' % CSS]
    # ---- part 1: what the templates share
    out.append('<section class="page"><div class="eyebrow">Prompt Helper templates &middot; part 1</div><h1>What all %d templates share</h1>'
               '<p class="lead">Every template is built from the same kinds of slide, in the same design. A template differs only in <b>which</b> of them it holds and <b>in what order</b>. '
               'Each box holds an instruction in [square brackets] that Copilot replaces with words.</p><div class="grid">' % N)
    for title, tpl, layout, what in COMMON:
        out.append('<div class="item">%s<b>%s</b><span>%s <em>In %d of %d.</em></span></div>' % (img(shot(tpl, layout)), title, what, count[title], N))
    out.append('</div></section>')
    # ---- the list of the 17
    rows, order = [], []
    for kind, k in SPEC["deck"].items():
        for time, short in SPEC["times"].items():
            order.append(("%s-%s" % (k["file"], short), "%s, %s" % (k["label"], TIME[time][0].lower()), KIND[kind][1] + " " + TIME[time][1],
                          "Job <b>Presentation</b> &middot; purpose <b>%s</b> &middot; length <b>%s</b>" % (KIND[kind][0], TIME[time][0]),
                          [k["parts"][p] for p in k[time]]))
    g = SPEC["guide"]
    order.append((g["file"], "Step-by-Step Guide", "Show a reader how to do a task, with pictures. The step that causes the most mistakes gets its own slide.",
                  "Job <b>Step-by-Step Guide</b> &middot; any answers", g["slides"]))
    out.append('<section class="page"><div class="eyebrow">Prompt Helper templates &middot; part 2</div><h1>The %d templates</h1>'
               '<p class="lead">The app hands out exactly one of these when "Download template" is clicked. Which one depends only on the choices on the Details screen. '
               '"Test My Plan" has no template: its result is a chat reply.</p><table><tr><th></th><th>Template</th><th>What makes the app hand it out</th><th>Slides</th></tr>' % N)
    for n, (key, name, why, trig, parts) in enumerate(order, 1):
        out.append('<tr><td class="n">%d</td><td><b>%s</b></td><td>%s</td><td>%d</td></tr>' % (n, name, trig, len(shots[key])))
    out.append('</table><p class="foot">After the template is attached, Copilot asks its short questions. An answer can add, move or drop a slide of the template; the pages that follow show each template as it is downloaded.</p></section>')
    # ---- part 2: each template
    out.append('<section>')
    for n, (key, name, why, trig, parts) in enumerate(order, 1):
        cover = [] if key.endswith("-page") else ["Cover"]
        caps = cover + [('"%s"' % p[1] if p[0] == "Section" else p[1].split(". ")[0].split(":")[0].replace(", in one sentence", "")) for p in parts]
        if key == SPEC["guide"]["file"]:      # the guide's parts are written as instructions; these say the same in a few words
            caps = ["Cover", "The whole task at a glance", "One screen or part", "The next screen or part", "If this happens, do this", "The step that causes the most mistakes"]
        lays = cover + [p[0] for p in parts]
        strip = "".join('<figure>%s<figcaption><b>%d %s</b>%s</figcaption></figure>' % (img(d), i + 1, lays[i], "" if lays[i] == "Cover" else "<br>" + caps[i][0].upper() + caps[i][1:])
                        for i, d in enumerate(shots[key]))
        out.append('<div class="tpl"><h2><i>%d</i>%s</h2><div class="meta"><div><small>Purpose</small>%s</div><div><small>Trigger</small>%s</div></div><div class="strip">%s</div></div>'
                   % (n, name, why, trig, strip))
    out.append('<p class="foot">Prompt Helper %s. Slides drawn with LibreOffice from template/variants/. In PowerPoint, the empty picture boxes of the guide show a "picture" prompt.</p></section></body></html>' % VERSION)
    return "".join(out)


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit("playwright is not installed (see the top of tools/test.py). No PDF was made.")
    tmp = Path(tempfile.mkdtemp())
    try:
        shots = draw(tmp)
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(); pg.set_content(html(shots)); pg.wait_for_timeout(800)
            OUT.parent.mkdir(parents=True, exist_ok=True)
            pg.pdf(path=str(OUT), format="A4", landscape=True, print_background=True, prefer_css_page_size=True)
            b.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print("wrote %s (%d templates, %d slides, %d KB)" % (OUT, len(shots), sum(len(v) for v in shots.values()), OUT.stat().st_size // 1024))


if __name__ == "__main__":
    sys.exit(main())
