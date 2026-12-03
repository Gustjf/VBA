#!/usr/bin/env python3
"""Build one PowerPoint template for each variant: template/variants/*.pptx.

    python tools/make_variants.py            (needs the python-pptx package, like tools/make_template.py)

Why: the general template gives Copilot a set of layouts and leaves the building of the story to Copilot. A weak model does
that badly. A variant template already holds every slide of the story, in order, on the right layout. In each box stands a
short instruction in [square brackets] that says what belongs there, and the speaker notes hold one too. Copilot only has to
replace the brackets with words. The work a strong model can do ahead of time is done here, once.

What it makes: 35 presentations (7 purposes x 5 lengths; the length "One page" is a single slide) and 1 step-by-step guide. "Test My Plan" needs none: its result is a
chat reply, not a file. The stories are in src/variants.json, which tools/build.py also reads, so the prompt and the template
always name the same slides.

Run it when src/variants.json or the design in tools/make_template.py changes. Then run tools/build.py and tools/test.py.
"""
import json
import sys
from pathlib import Path

sys.argv = sys.argv[:1]                       # make_template.py reads its output path from the arguments; it gets none here
sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_template as T                     # the slide master, the 16 layouts and the helpers; no slides yet

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "template" / "variants"
SPEC = json.loads((ROOT / "src" / "variants.json").read_text(encoding="utf-8"))
SOURCE = "[Source: the document and page, the email and date, or \"Author input\"]"


def cap(s): return s[0].upper() + s[1:]


def headline(about): return "[Headline of at most 10 words: %s]" % about.split(". ")[0]      # a second sentence is a note on the design, not part of the headline


def clear():
    """Take every slide out of the presentation, so the next variant starts with the layouts only."""
    ids = T.prs.slides._sldIdLst
    for sid in list(ids):
        T.prs.part.drop_rel(sid.rId); ids.remove(sid)


def compare(sl, plain, chosen=True, heads=None):
    """The table of the Compare Options slide. plain: two columns for a guide ("If this happens" / "Do this").
    chosen=False: three equal columns with no RECOMMENDED mark, for a comparison that recommends nothing (findings)."""
    if plain:
        rows = [["If this happens", "Do this"]] + [["[What the reader sees, case %d]" % i, [("[What the reader does: a short command]", {"bold": False})]] for i in (1, 2, 3, 4)]
        T.table(sl, T.MX, T.TOP + 0.1, T.CW, rows, [T.CW * 0.42, T.CW * 0.58], row_h=0.72, size=18, head_size=14)
        return
    topics = [("[Topic %d]" % i, ["[value]"] * 3) for i in (1, 2, 3, 4)]
    if not chosen: T.compare_table(sl, ["[%s]" % h for h in heads or ("Segment or market A", "Segment or market B", "Segment or market C")], topics)
    else: T.compare_table(sl, ["[Option A]", "[The chosen option]", "[Option C]"], topics, chosen=2)


# what stands in the notes of a slide that holds a table, after "On the slide:". It is an instruction for Copilot, and it
# goes away with the bracket it stands in.
ROWS = "one row for each %s. Add or delete rows so that no row is empty (%s)"
ON_SLIDE = {
    "Scorecard": ROWS % ("measure", "1 to 6 rows") + ". Use the column names of my file. Delete a column that has no numbers. "
                 "The status is two or three words (As planned, Ahead of plan, Behind plan); make the dot and the gap amber for a measure that is behind",
    "Steps": ROWS % ("step, in order", "2 to 6 rows"),
    "Next Steps": ROWS % ("next step", "1 to 4 rows"),
    "Cost and Return": "replace [Year 1] and the other years with the real years. Write [ADD] in a cell whose number is missing; never invent one. Delete a row that does not apply",
    "Chart": "I paste my own chart from Excel into the frame. Never draw or invent a chart. Tell me at hand-over which chart fits this slide",
}


def slide(part, says, guide=False):
    """One slide of a story. part = [layout, what the slide is about] or ["Section", title, what its line says]."""
    layout, about = part[0], part[1]
    first, _, rest = about.partition(". ")
    first = first.replace(" in one sentence", "")          # "3 or 4 sentences about the goal", not "about the goal in one sentence"
    on = "; ".join(x for x in (rest[:1].lower() + rest[1:] if rest else "", ON_SLIDE.get(layout, "")) if x)
    note = "[%s: 3 or 4 plain sentences about %s%s]" % (says, first, ". On the slide: " + on if on else "")
    if guide: note = "[%s: one line on what the reader does on this slide%s]" % (says, ". On the slide: " + on if on else "")      # a guide's notes are one line each
    if layout == "Section":
        sl = T.new("Section", about, {1: "[%s, in one line]" % cap(part[2])})
        T.notes(sl, "[%s: one sentence that leads into this part]" % says); return sl
    if layout == "Statement":
        sl = T.new(layout, "[%s, at most 10 words]" % cap(about), {2: "[%s]" % (part[2] if len(part) > 2 else "One supporting line: the fact that makes it true")})
    elif layout == "Three Points":
        f = {}
        head, line = part[2] if len(part) > 2 else ("Point", "One short line that proves it")
        for i in range(3): f[10 + i] = "[%s %d]" % (head, i + 1); f[20 + i] = "[%s]" % line
        sl = T.new(layout, headline(about), f)
    elif layout == "Scorecard":
        sl = T.new(layout, headline(about), {40: SOURCE})
        T.scorecard(sl, [["[Measure %d, with its unit]" % i, "[00]", "[00]", "[+0%]", "[00]", "[Status]"] for i in (1, 2, 3, 4)])
    elif layout == "Cost and Return":
        sl = T.new(layout, headline(about), {10: "[The money and people we ask for]", 11: "[Years and months]",
                                             20: "[What the numbers assume or leave out, in one line]", 40: SOURCE})
        T.cost_table(sl, ["[Year 1]", "[Year 2]", "[Year 3]"], [[k, "[00]", "[00]", "[00]", "[00]"] for k in
                     ("What we invest, [unit]", "People we add", "What it returns, [unit]", "Return less investment, [unit]")])
    elif layout == "Chart":
        f = {40: SOURCE}
        for i in range(3): f[10 + i] = "[What the chart shows, point %d]" % (i + 1); f[20 + i] = "[One short line on why]"
        sl = T.new(layout, headline(about), f)
    elif layout == "One Page":
        blocks, (numbers, kind, *heads), (need_label, need) = part[2], part[3], part[4]
        f = {10 + i: "[%s]" % b[1] for i, b in enumerate(blocks)}; f.update({13: "[%s]" % need, 40: SOURCE})
        sl = T.new(layout, "[%s, at most 14 words]" % cap(about), f)
        T.one_page(sl, [b[0] for b in blocks], numbers, need_label)
        if kind == "score": T.page_table(sl, kind, [["[Measure %d, with its unit]" % i, "[00]", "[00]", "[+0%]", "[Status]"] for i in (1, 2, 3, 4)])
        elif kind == "cost": T.page_table(sl, kind, [[k_, "[00]", "[00]", "[00]", "[00]"] for k_ in ("What we invest, [unit]", "People we add", "What it returns, [unit]", "Return less investment, [unit]")],
                                          ["[Year 1]", "[Year 2]", "[Year 3]"])
        else: T.page_table(sl, kind, [["[Topic %d]" % i, "[value]", "[value]", "[value]"] for i in (1, 2, 3, 4)],
                           ["[%s]" % h for h in heads[0]] if heads else ["[Option A]", "[Chosen option]", "[Option C]"])
        note = "[%s: 3 or 4 plain sentences. On the slide: keep the label of each block; a block holds at most three short lines. In the table: %s]" % (says, {
            "score": "one row for each measure, at most 5 rows; delete a row or a column that has no numbers; make the dot and the gap amber for a measure that is behind",
            "cost": "replace [Year 1] and the other years with the real years; write [ADD] in a cell whose number is missing, never invent one",
            "choice": "the chosen option stands in the shaded column; at most 4 rows", "compare": "at most 4 rows, a few words in each cell"}[kind])
    elif layout == "Compare Options":
        sl = T.new(layout, headline(about.split(". ")[0] if not guide else "what to do when something goes wrong"), {} if guide else {40: SOURCE})
        if guide:                                   # a table of cases has no source line: take the empty box off the slide
            for p_ in list(sl.placeholders):
                if p_.placeholder_format.idx == 40: T.sp_tree(sl).remove(p_._element)
        compare(sl, guide, chosen=len(part) < 3 or part[2] != "no choice", heads=part[3] if len(part) > 3 else None)
    elif layout == "Steps":
        sl = T.new(layout, headline(about))
        if guide: heads, cells = ["Screen or tool", "What the reader does"], ["[Screen or tool]", "[One short line on what the reader does]"]
        elif len(part) > 2: heads, cells = [part[2], "What we did"], ["[%s]" % part[2], "[One short line on what we did]"]
        else: heads, cells = ["Owner", "Date", "What happens"], ["[Owner]", "[Date]", "[One short line on what happens]"]
        T.steps_table(sl, heads, [["[Step %d name]" % i] + cells for i in (1, 2, 3, 4)])
    elif layout == "Next Steps":
        sl = T.new(layout, headline("the next steps, and " + about), {10: "[%s, in one sentence]" % cap(about)})
        T.next_table(sl, [["[Next step %d in a few words]" % i, "[Owner]", "[Date]"] for i in (1, 2, 3)])
    elif layout == "Annotated Picture":
        f = {}
        for i in range(3): f[10 + i] = "[What circle %d shows]" % (i + 1); f[20 + i] = "[What the reader does with it]"
        sl = T.new(layout, "[Name of the screen or part]", f)
        for (mx, my), i in zip(((1.5, 2.6), (4.9, 3.0), (7.0, 5.2)), range(3)): T.marker(sl, mx, my, i + 1, T.STEP[i], d=0.42)
        note = "[%s: one line on what the reader does on this slide. On the slide: put the real picture in the picture box, and move each numbered circle BESIDE what it points to, never on top of it.]" % says
    elif layout == "Key Step":
        sl = T.new(layout, "[Name of the step that causes the most mistakes]",
                   {10: "[First short command]", 11: "[Second short command]", 12: "[Third short command]",
                    13: "[Check: the exact result to expect]", 20: "Do not: [the mistake that spoils the result]"})
        note = "[%s: one line on what the reader does on this slide. On the slide: put a picture of the correct result in the picture box.]" % says
    else:
        raise SystemExit("src/variants.json names a layout this tool cannot fill: " + layout)
    for p_ in sl.placeholders:
        if "FOOTER" in str(p_.placeholder_format.type): p_.text = "[Presentation title]"
    T.notes(sl, note)
    return sl


def save(name, title):
    OUT.mkdir(parents=True, exist_ok=True)
    T.prs.core_properties.title = title
    T.prs.core_properties.author = "Prompt Helper"
    T.prs.save(OUT / (name + ".pptx"))
    return len(T.prs.slides._sldIdLst)


def main():
    made = []
    for kind, k in SPEC["deck"].items():
        for time, short in SPEC["times"].items():
            clear()
            says = "The detail behind this page" if short == "page" else "The detail behind this slide" if short == "read" else "What I say"
            if short != "page":                         # the one-page summary is one slide: it has no cover
                sl = T.new("Cover", "[Title of 2 to 5 words]", {1: "[One-line subtitle]\nPrepared for [the audience]", 13: "[Why this presentation exists, in one sentence]"})
                T.notes(sl, "[%s: one or two sentences that open the presentation]" % says)
            for key in k[time]: slide(k["parts"][key], says)
            made.append(("%s-%s" % (k["file"], short), save("%s-%s" % (k["file"], short), "Doosan Bobcat presentation: %s, %s" % (kind.lower(), time.lower()))))
    clear()
    g = SPEC["guide"]
    sl = T.new("Cover", "[Name of the task]", {1: "[Who the guide is for]", 13: "[What the reader can do after this guide, in one sentence]"})
    T.notes(sl, "[One line on what this guide is for]")
    for part in g["slides"]: slide(part, "Speaker notes", guide=True)
    made.append((g["file"], save(g["file"], "Doosan Bobcat step-by-step guide")))
    for old in OUT.glob("*.pptx"):
        if old.stem not in dict(made): old.unlink()            # a variant that no longer exists
    print("wrote %d templates to template/variants/: " % len(made) + ", ".join("%s (%d slides)" % m for m in made))


if __name__ == "__main__":
    main()
