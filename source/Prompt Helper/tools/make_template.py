#!/usr/bin/env python3
"""Build template/Doosan-Bobcat-Template.pptx, the PowerPoint template the app hands out.

    python tools/make_template.py            (needs the python-pptx package: pip install python-pptx)

Run it only when the template itself changes. Afterwards run tools/make_thumbs.py (the job cards show pictures of
the sample slides) and then tools/build.py.

What it makes: a slide master, 17 layouts and 13 sample slides. Every slide pattern is a real layout, named exactly as
the prompts in src/app.html name it: Cover, Section, Statement, Three Points, Scorecard, Compare Options, Steps,
Cost and Return, Chart, One Page, Next Steps, Annotated Picture, Key Step.
If you rename a layout here, rename it in the prompts too (search src/app.html for PATTERNS).

The look is "quiet report" (decision 69): no filled cards, thin lines, dark numbers, small labels. Blue is kept for the
accent rule, a label, the chosen column of a comparison and the one band on the last slide. A table is drawn on its
slide (Scorecard, Compare Options, Steps, Cost and Return, Next Steps), because a table cannot be a placeholder: the
helpers scorecard(), steps_table(), next_table() and cost_table() below draw them, for the samples here and for
tools/make_variants.py.
"""
import copy, re, sys
from pathlib import Path
try:
    import pptx  # noqa: F401
except ImportError:
    raise SystemExit("this tool needs the python-pptx package. Install it with: pip install python-pptx")
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt
from lxml import etree

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "template" / "Doosan-Bobcat-Template.pptx"
DOOSAN, BOBCAT = ROOT / "src/assets/doosan_logo.png", ROOT / "src/assets/bobcat_logo.png"
DOOSAN_R, BOBCAT_R = 826 / 118, 1800 / 516  # width / height

BLUE, BAND, PEACH, YELLOW = "005EB8", "EAF2FB", "FCE4D6", "FFFFCC"
ORANGE, AMBER, INK, MUTED, LINE, PAPER = "C55A11", "C98A1B", "1A1A1A", "5B6472", "C9D3E0", "F7F9FC"
STEP = ["C55A11", "548235", "7030A0", "BF8F00", "C00000"]
FONT = "Segoe UI"
W, H = 13.333, 7.5
NS = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "p": "http://schemas.openxmlformats.org/presentationml/2006/main"}


def rgb(h): return RGBColor.from_string(h)


# ---------------------------------------------------------------- drawing helpers (work on a slide)
def box(sl, x, y, w, h, fill=None, line=None, lw=0.75, shape=MSO_SHAPE.RECTANGLE, name=None):
    s = sl.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    s.shadow.inherit = False
    if fill: s.fill.solid(); s.fill.fore_color.rgb = rgb(fill)
    else: s.fill.background()
    if line: s.line.color.rgb = rgb(line); s.line.width = Pt(lw)
    else: s.line.fill.background()
    if name: s.name = name
    eff = s._element.find(".//a:effectRef", NS)
    if eff is not None: eff.set("idx", "0")  # no theme shadow
    tf = s.text_frame
    tf.margin_left = tf.margin_right = Inches(0.1); tf.margin_top = tf.margin_bottom = Inches(0.06)
    return s


def write(shape, paras, size=11, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, bullet=False):
    """paras: list of str, or of list of (text, {bold, color, size, italic}) runs."""
    tf = shape.text_frame; tf.word_wrap = True; tf.vertical_anchor = anchor
    for i, para in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        runs = [(para, {})] if isinstance(para, str) else para
        if bullet:
            pPr = p._p.get_or_add_pPr(); pPr.set("marL", "171450"); pPr.set("indent", "-171450")
            bu = etree.SubElement(pPr, qn("a:buChar")); bu.set("char", "•")
        for text, o in runs:
            r = p.add_run(); r.text = text; f = r.font
            f.name = FONT; f.size = Pt(o.get("size", size)); f.bold = o.get("bold", bold)
            f.italic = o.get("italic", False); f.color.rgb = rgb(o.get("color", color))
    return shape


def text(sl, x, y, w, h, paras, **kw):
    s = sl.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = s.text_frame; tf.margin_left = tf.margin_right = 0; tf.margin_top = tf.margin_bottom = 0
    return write(s, paras, **kw)


def arrow(sl, x1, y1, x2, y2, color=INK, lw=1.5):
    c = sl.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color); c.line.width = Pt(lw)
    ln = c.line._get_or_add_ln(); tail = etree.SubElement(ln, qn("a:tailEnd")); tail.set("type", "triangle")
    return c


def marker(sl, x, y, label, color=BLUE, d=0.3):
    m = box(sl, x, y, d, d, fill=color, line="FFFFFF", lw=1, shape=MSO_SHAPE.OVAL, name="Marker")
    m.text_frame.margin_left = m.text_frame.margin_right = 0; m.text_frame.margin_top = m.text_frame.margin_bottom = 0
    return write(m, [str(label)], size=10, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


def picture_slot(sl, x, y, w, h, label):
    s = box(sl, x, y, w, h, fill="F1F4F8", line="8A94A3", lw=1, name="Picture slot")
    s.line.dash_style = 4  # dash
    return write(s, [label], size=11, color=MUTED, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


def picture_frame(sl, x, y, w, h, label="Picture"):
    """Part of a layout: a quiet frame that shows where the picture goes. The picture placeholder lies over it, so a picture
    covers it; with no picture yet, the slide shows a clean, labelled place and not a bare gap."""
    s = box(sl, x, y, w, h, fill=PAPER, line=LINE, lw=1, shape=MSO_SHAPE.ROUNDED_RECTANGLE, name="Picture frame")
    s.adjustments[0] = 0.02; s.line.dash_style = 4  # dash
    return write(s, [label], size=12, color="8A94A3", align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


def rule_under(cell, color=LINE, pt=0.75):
    """A thin line under a table cell and none on its other sides, so the rows of a table read as rows."""
    tc = cell._tc.get_or_add_tcPr()
    for side in ("a:lnB", "a:lnT", "a:lnR", "a:lnL"):          # put in backwards: the four must stand first, in the order L, R, T, B
        old = tc.find(qn(side))
        if old is not None: tc.remove(old)
        ln = etree.Element(qn(side)); tc.insert(0, ln)
        if side == "a:lnB":
            ln.set("w", str(int(pt * 12700))); ln.set("cap", "flat"); ln.set("cmpd", "sng"); ln.set("algn", "ctr")
            etree.SubElement(etree.SubElement(ln, qn("a:solidFill")), qn("a:srgbClr")).set("val", color)
            etree.SubElement(ln, qn("a:prstDash")).set("val", "solid")
        else:
            ln.set("w", "0"); etree.SubElement(ln, qn("a:noFill"))


def table(sl, x, y, w, rows, widths, bands=(), row_h=0.34, size=10.5, aligns=None, head_h=None, head_size=12, bold_first=True):
    """A quiet table: no fills, a dark line under the header row and a thin line under every other row. rows[0] is the
    header. A cell is a string, or a list of (text, {bold, color}) runs. aligns: one of "l", "r", "c" for each column."""
    head_h = head_h or min(row_h, 0.45)
    gf = sl.shapes.add_table(len(rows), len(rows[0]), Inches(x), Inches(y), Inches(w), Inches(head_h + row_h * (len(rows) - 1)))
    t = gf.table
    pr = gf._element.find(".//a:tblPr", NS); pr.set("firstRow", "0"); pr.set("bandRow", "0")      # no theme styling of its own
    for i, cw in enumerate(widths): t.columns[i].width = Inches(cw)
    for r, row in enumerate(rows):
        head = r == 0; t.rows[r].height = Inches(head_h if head else row_h)
        for c, val in enumerate(row):
            cell = t.cell(r, c); cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(BAND if r in bands else "FFFFFF")
            cell.margin_left = cell.margin_right = Inches(0.1); cell.margin_top = cell.margin_bottom = Inches(0.04)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            p.alignment = {"l": PP_ALIGN.LEFT, "r": PP_ALIGN.RIGHT, "c": PP_ALIGN.CENTER}[aligns[c] if aligns else "l"]
            for txt, o in ([(val, {})] if isinstance(val, str) else val):
                run = p.add_run(); run.text = txt; run.font.name = FONT
                run.font.size = Pt(head_size if head else size)
                run.font.bold = o.get("bold", True if head else (bold_first and c == 0) or r in bands)
                run.font.color.rgb = rgb(o.get("color", MUTED if head else INK))
            rule_under(cell, INK if head else LINE, 1.25 if head else 0.75)
    return t


def shade(tb, col, rows, head_color=BLUE):
    """Mark one column of a table as the chosen one: a light-blue band, bold text and a blue header."""
    for r in range(rows):
        cell = tb.cell(r, col); cell.fill.fore_color.rgb = rgb(BAND)
        for run in cell.text_frame.paragraphs[0].runs:
            run.font.bold = True
            if r == 0: run.font.color.rgb = rgb(head_color)


DOT = "\u25CF "          # the status mark of a Scorecard row: a dot in blue (as planned), green (ahead) or amber (behind)


def scorecard(sl, rows, y=None, row_h=0.6, size=16):
    """The table of a Scorecard slide. rows: [measure, plan, actual, against plan, last year, status] for each measure."""
    head = ["Measure", "Plan", "Actual", "Against plan", "Last year", "Status"]
    body = [[m, p_, [(a, {"bold": True})], g, ly, [(DOT, {"color": BLUE, "bold": True}), (st, {})]] for m, p_, a, g, ly, st in rows]
    return table(sl, MX, TOP if y is None else y, CW, [head] + body, [4.0, 1.45, 1.45, 1.85, 1.45, CW - 10.2], row_h=row_h, size=size,
                 aligns="lrrrrl")


def steps_table(sl, heads, rows, row_h=0.72, size=17):
    """The table of a Steps slide: a blue number, the step's name, then the columns named in heads (the last one is the wide one)."""
    n = len(heads); mid = [1.9, 2.0] if n == 3 else [2.9] if n == 2 else []      # one middle column: wide enough for "[Data or source]" on one line
    widths = [0.55, 3.3] + mid + [CW - 3.85 - sum(mid)]
    body = [[[(str(i + 1), {"color": BLUE, "bold": True})], [(r[0], {"bold": True})]] + [[(v, {"bold": False, "color": MUTED if k == len(r) - 2 else INK})] for k, v in enumerate(r[1:])]
            for i, r in enumerate(rows)]
    return table(sl, MX, TOP, CW, [["", "Step"] + heads] + body, widths, row_h=row_h, size=size)


def next_table(sl, rows, row_h=0.58, size=17):
    """The next steps under the blue band of a Next Steps slide: next step, owner, date."""
    body = [[a, [(b, {"bold": False})], [(c, {"bold": False, "color": MUTED})]] for a, b, c in rows]
    return table(sl, MX, TOP + NEED_H + 0.3, CW, [["Next step", "Owner", "Date"]] + body, [6.5, 2.9, CW - 9.4], row_h=row_h, size=size)


def cost_table(sl, years, rows, row_h=0.66, size=16):
    """The table of a Cost and Return slide: a row for each line of money or people, a column for each year, and the total."""
    body = [[r[0]] + [[(v, {"bold": i == len(rows) - 1 or k == len(r) - 2})] for k, v in enumerate(r[1:])] for i, r in enumerate(rows)]
    return table(sl, MX, TOP, COST_W, [[""] + years + ["Total"]] + body, [3.9, 1.05, 1.05, 1.05, COST_W - 7.05], row_h=row_h, size=size, aligns="lrrrr")


def notes(sl, msg): sl.notes_slide.notes_text_frame.text = msg


# ---------------------------------------------------------------- master / layout surgery
def sp_tree(part_obj): return part_obj._element.find(".//p:cSld/p:spTree", NS)


def adopt(tmp_slide, target, pictures=()):
    """Move every shape drawn on tmp_slide into a master or layout (behind its placeholders)."""
    tree = sp_tree(target)
    first_ph = next((i for i, el in enumerate(tree) if el.find(".//p:nvPr/p:ph", NS) is not None), len(tree))
    for el in list(sp_tree(tmp_slide))[2:]:
        if el.tag == qn("p:pic"):
            blip = el.find(".//a:blip", NS)
            src = tmp_slide.part.related_part(blip.get(qn("r:embed")))
            blip.set(qn("r:embed"), target.part.relate_to(src, RT.IMAGE))
        tree.insert(first_ph, el); first_ph += 1


def ph(target, kind=None, idx=None):
    for el in sp_tree(target):
        p = el.find(".//p:nvPr/p:ph", NS)
        if p is None: continue
        if kind is not None and p.get("type", "body") != kind: continue
        if idx is not None and p.get("idx") != str(idx): continue
        return el
    return None


def place(el, x, y, w, h):
    spPr = el.find("p:spPr", NS)
    for old in spPr.findall("a:xfrm", NS): spPr.remove(old)
    xfrm = etree.SubElement(spPr, qn("a:xfrm")); spPr.insert(0, xfrm)
    off = etree.SubElement(xfrm, qn("a:off")); off.set("x", str(Inches(x))); off.set("y", str(Inches(y)))
    ext = etree.SubElement(xfrm, qn("a:ext")); ext.set("cx", str(Inches(w))); ext.set("cy", str(Inches(h)))


def style(el, size, color=INK, bold=False, align="l", anchor="t", bullets=True, caps=False, prompt=None):
    """Set a placeholder's level-1 look through its list style, and its prompt text."""
    tx = el.find("p:txBody", NS)
    body = tx.find("a:bodyPr", NS); body.set("anchor", anchor); body.set("lIns", "0"); body.set("rIns", "0")
    body.set("tIns", "0"); body.set("bIns", "0")
    for c in list(body): body.remove(c)
    etree.SubElement(body, qn("a:normAutofit"))
    lst = tx.find("a:lstStyle", NS)
    for c in list(lst): lst.remove(c)
    lvl = etree.SubElement(lst, qn("a:lvl1pPr")); lvl.set("algn", align)
    if not bullets: lvl.set("marL", "0"); lvl.set("indent", "0"); etree.SubElement(lvl, qn("a:buNone"))
    d = etree.SubElement(lvl, qn("a:defRPr")); d.set("sz", str(int(size * 100))); d.set("b", "1" if bold else "0")
    if caps: d.set("cap", "all")
    f = etree.SubElement(etree.SubElement(d, qn("a:solidFill")), qn("a:srgbClr")); f.set("val", color)
    if prompt is not None:
        for p in tx.findall("a:p", NS): tx.remove(p)
        p = etree.SubElement(tx, qn("a:p")); r = etree.SubElement(p, qn("a:r"))
        etree.SubElement(r, qn("a:rPr")).set("lang", "en-US"); etree.SubElement(r, qn("a:t")).text = prompt


def add_text_ph(layout, like, idx, name, x, y, w, h, **st):
    """Clone a body placeholder into a new text placeholder (used for the subtitle line)."""
    el = copy.deepcopy(like)
    el.find(".//p:cNvPr", NS).set("name", name); el.find(".//p:cNvPr", NS).set("id", str(900 + idx))
    p = el.find(".//p:nvPr/p:ph", NS); p.set("type", "body"); p.set("idx", str(idx)); p.set("sz", "quarter")
    sp_tree(layout).append(el); place(el, x, y, w, h); style(el, **st)
    return el


def drop(target, kinds):
    for el in list(sp_tree(target)):
        p = el.find(".//p:nvPr/p:ph", NS)
        if p is not None and p.get("type") in kinds: sp_tree(target).remove(el)


def footer_fields(sl):
    """Copy the layout's footer, date and sheet-number placeholders onto a slide."""
    for kind in ("dt", "ftr", "sldNum"):
        src = ph(sl.slide_layout, kind)
        if src is None: continue
        el = copy.deepcopy(src); sp_tree(sl).append(el)
        if kind == "sldNum":
            para = el.find("p:txBody/a:p", NS)
            if para.find("a:r", NS) is None:
                lead = etree.Element(qn("a:r")); etree.SubElement(lead, qn("a:rPr")).set("lang", "en-US")
                etree.SubElement(lead, qn("a:t")).text = "Sheet "
                para.insert(1 if para.find("a:pPr", NS) is not None else 0, lead)


# ---------------------------------------------------------------- build
prs = Presentation()
prs.slide_width, prs.slide_height = Inches(W), Inches(H)
master = prs.slide_master
L = {l.name: l for l in master.slide_layouts}
scratch = lambda: prs.slides.add_slide(L["Blank"])
MX, CW = 0.6, W - 1.2          # side margin and content width
TOP, BOT = 2.0, 6.45           # content area

# theme: colours and fonts
theme = master.part.part_related_by(RT.THEME)
xml = theme.blob.decode("utf-8")
for tag, val in {"dk2": "0B2A4A", "lt2": BAND, "accent1": BLUE, "accent2": AMBER, "accent3": ORANGE,
                 "accent4": "548235", "accent5": "7030A0", "accent6": MUTED, "hlink": BLUE, "folHlink": MUTED}.items():
    xml = re.sub(rf"(<a:{tag}>)\s*<a:(?:srgbClr|sysClr)[^>]*?/>", rf'\1<a:srgbClr val="{val}"/>', xml)
xml = re.sub(r'(<a:(?:majorFont|minorFont)>\s*<a:latin typeface=")[^"]*', rf"\1{FONT}", xml)
xml = xml.replace('name="Office Theme"', 'name="Doosan Bobcat"')
theme._blob = xml.encode("utf-8")

# master: accent rule, headline, body, footer line, logos, footer fields
TITLE = (MX, 0.62, 11.2, 1.05)
place(ph(master, "title"), *TITLE)
style(ph(master, "title"), 30, INK, bold=True, anchor="t", bullets=False)
place(ph(master, "body"), MX, TOP, CW, BOT - TOP)
for kind, x, w in (("ftr", 4.2, 7.2), ("dt", 9.0, 0.1), ("sldNum", 11.75, 0.98)):
    el = ph(master, kind); place(el, x, 6.98, w, 0.3); style(el, 10, MUTED, align="r", anchor="ctr", bullets=False)
styles = master._element.find("p:txStyles", NS)
for d in styles.find("p:titleStyle", NS).iter(qn("a:defRPr")): d.set("sz", "3000"); d.set("b", "1")
for i, sz in enumerate((2000, 1800, 1600, 1400, 1400), 1):
    styles.find(f"p:bodyStyle/a:lvl{i}pPr", NS).find("a:defRPr", NS).set("sz", str(sz))

t = scratch()
box(t, MX, 0.4, 0.75, 0.07, fill=BLUE, name="Accent rule")
box(t, MX, 6.86, CW, 0.012, fill=LINE, name="Footer line")
t.shapes.add_picture(str(DOOSAN), Inches(MX), Inches(7.04), height=Inches(0.19)).name = "Doosan logo"
t.shapes.add_picture(str(BOBCAT), Inches(MX + 0.19 * DOOSAN_R + 0.28), Inches(6.955), height=Inches(0.36)).name = "Bobcat logo"
adopt(t, master)


def drop_idx(lay, keep):
    for el in list(sp_tree(lay)):
        p_ = el.find(".//p:nvPr/p:ph", NS)
        if p_ is not None and p_.get("type", "body") not in ("title", "ctrTitle", "ftr", "sldNum", "dt", "pic", "subTitle") and p_.get("idx") not in keep:
            sp_tree(lay).remove(el)


def content_layout(name, new_name, keep=()):
    lay = L[name]; lay.name = new_name
    drop(lay, {"dt"}); drop_idx(lay, {str(k) for k in keep})
    for kind, x, w in (("ftr", 4.2, 7.2), ("sldNum", 11.75, 0.98)):
        el = ph(lay, kind)
        if el is not None: place(el, x, 6.98, w, 0.3)
    place(ph(lay, "title"), *TITLE)
    return lay


lay = content_layout("Title and Content", "Title and Content", keep=(1,))
place(ph(lay, "body", 1), MX, TOP, CW, BOT - TOP)

lay = content_layout("Two Content", "Two Content", keep=(1, 2))
place(ph(lay, idx=1), MX, TOP, 5.85, BOT - TOP); place(ph(lay, idx=2), MX + 6.28, TOP, 5.85, BOT - TOP)

content_layout("Title Only", "Title Only")

lay = content_layout("Picture with Caption", "Picture and Text", keep=(2,))
place(ph(lay, "pic"), MX, TOP, 6.6, BOT - TOP - 0.15)
style(ph(lay, "title"), 30, INK, bold=True, anchor="t", bullets=False)
cap = ph(lay, idx=2); place(cap, MX + 7.1, TOP + 0.2, CW - 7.1, BOT - TOP - 0.2)
style(cap, 22, INK, prompt="First short point\nSecond short point\nThird short point")
for kid in list(cap.find("p:txBody/a:bodyPr", NS)): cap.find("p:txBody/a:bodyPr", NS).remove(kid)
lv = cap.find("p:txBody/a:lstStyle/a:lvl1pPr", NS); lv.set("marL", "285750"); lv.set("indent", "-285750")
sb = etree.SubElement(lv, qn("a:spcBef")); etree.SubElement(sb, qn("a:spcPts")).set("val", "1400"); lv.insert(0, sb)
bu = etree.Element(qn("a:buChar")); bu.set("char", "•"); lv.insert(1, bu)
PIC = ph(lay, "pic")
t = scratch(); picture_frame(t, MX, TOP, 6.6, BOT - TOP - 0.15, "Picture, chart or screenshot"); adopt(t, lay)

# Statement: one big sentence
lay = content_layout("Content with Caption", "Statement", keep=(2,))
place(ph(lay, "title"), MX, 2.0, 11.0, 2.3)
style(ph(lay, "title"), 44, INK, bold=True, anchor="b", bullets=False, prompt="The one thing to remember, in one short sentence.")
sup = ph(lay, idx=2); place(sup, MX, 4.5, 10.0, 1.0)
style(sup, 22, MUTED, bullets=False, prompt="One supporting line: the fact that makes it true.")

# Section break: a white slide like the others (logos and footer line from the master), marked as a break by a blue bar down
# the left edge and a large title. It was a slide filled with blue until V0.99991; the owner did not want all-blue slides.
lay = L["Section Header"]; lay.name = "Section"; lay._element.set("showMasterSp", "0")
drop(lay, {"dt", "ftr", "sldNum"})
place(ph(lay, "title"), 1.25, 2.2, 10.6, 1.7)
style(ph(lay, "title"), 48, INK, bold=True, anchor="b", bullets=False, prompt="Section title")
sub = ph(lay, idx=1); place(sub, 1.25, 4.3, 10.6, 0.9)
style(sub, 22, MUTED, bullets=False, prompt="What this part covers, in one line")
t = scratch()
box(t, 0, 0, 0.42, H, fill=BLUE, name="Section bar")
box(t, 1.25, 4.02, 0.9, 0.07, fill=BLUE, name="Section rule")
box(t, 1.25, 6.86, W - 1.25 - MX, 0.012, fill=LINE, name="Footer line")          # the master's footer, drawn here: the master's own shapes are off
t.shapes.add_picture(str(DOOSAN), Inches(1.25), Inches(7.04), height=Inches(0.19)).name = "Doosan logo"
t.shapes.add_picture(str(BOBCAT), Inches(1.25 + 0.19 * DOOSAN_R + 0.28), Inches(6.955), height=Inches(0.36)).name = "Bobcat logo"
adopt(t, lay)

# Cover: a wide blue panel with the title, logos on the right
lay = L["Title Slide"]; lay.name = "Cover"; lay._element.set("showMasterSp", "0")
drop(lay, {"dt", "ftr", "sldNum"})
PANEL = 6.2
ttl = ph(lay, "ctrTitle"); place(ttl, 0.7, 1.3, PANEL - 1.3, 2.9)
style(ttl, 44, "FFFFFF", bold=True, anchor="b", bullets=False, prompt="Presentation title")
st = ph(lay, "subTitle"); place(st, 0.7, 4.65, PANEL - 1.3, 1.3)
style(st, 18, "E3EEFA", bullets=False, prompt="One-line subtitle\nPrepared for the audience")
BODY = ph(L["Title and Content"], "body", 1)
add_text_ph(lay, BODY, 13, "Purpose", PANEL + 1.0, 4.35, W - PANEL - 2.0, 1.3,
            size=16, color=MUTED, bullets=False, align="ctr", prompt="Why this presentation exists, in one sentence")
t = scratch()
box(t, PANEL, 0, W - PANEL, H, fill=PAPER, name="Cover paper")
box(t, 0, 0, PANEL, H, fill=BLUE, name="Cover panel")
box(t, 0.7, 4.35, 0.8, 0.055, fill="8CC1EB", name="Cover rule")
text(t, 0.7, 6.6, PANEL - 1.3, 0.3, ["Doosan Bobcat North America"], size=11, color="CFE2F6", bold=True)
mid = PANEL + (W - PANEL) / 2
dw, bw = 3.1, 2.1
t.shapes.add_picture(str(DOOSAN), Inches(mid - dw / 2), Inches(2.45), width=Inches(dw)).name = "Doosan logo"
t.shapes.add_picture(str(BOBCAT), Inches(mid - bw / 2), Inches(3.2), width=Inches(bw)).name = "Bobcat logo"
adopt(t, lay)

# ---- pattern layouts: each is a copy of Title Only plus fixed artwork and fill-in placeholders
from pptx.opc.packuri import PackURI
from pptx.parts.slide import SlideLayoutPart
_n = [40]


def clone_layout(src, name):
    _n[0] += 1
    part = SlideLayoutPart.load(PackURI("/ppt/slideLayouts/slideLayout%d.xml" % _n[0]), src.part.content_type,
                                src.part.package, etree.tostring(src._element))
    part.relate_to(master.part, RT.SLIDE_MASTER)
    lst = master._element.find("p:sldLayoutIdLst", NS)
    el = etree.SubElement(lst, qn("p:sldLayoutId"))
    el.set("id", str(max(int(x.get("id")) for x in lst if x.get("id")) + 1))
    el.set(qn("r:id"), master.part.relate_to(part, RT.SLIDE_LAYOUT))
    lay = part.slide_layout; lay.name = name
    return lay


def tp(lay, idx, name, x, y, w, h, prompt, size=18, color=INK, bold=False, align="l", anchor="t"):
    return add_text_ph(lay, BODY, idx, name, x, y, w, h, size=size, color=color, bold=bold, align=align, anchor=anchor,
                       bullets=False, prompt=prompt)


def card(sl, x, y, w, h, fill=BAND, line=None, lw=1):
    c = box(sl, x, y, w, h, fill=fill, line=line, lw=lw, shape=MSO_SHAPE.ROUNDED_RECTANGLE, name="Card")
    c.adjustments[0] = 0.05
    return c


def disc(sl, x, y, d, label, fill=BLUE, color="FFFFFF", size=20):
    m = box(sl, x, y, d, d, fill=fill, shape=MSO_SHAPE.OVAL, name="Number")
    m.text_frame.margin_left = m.text_frame.margin_right = 0; m.text_frame.margin_top = m.text_frame.margin_bottom = 0
    return write(m, [str(label)], size=size, color=color, bold=True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


BASE = L["Title Only"]
gap = 0.32; cw = (CW - 2 * gap) / 3
SRC = dict(size=10, color="6B7280")

# Three Points: three columns under a blue rule. No cards and no large numerals (decision 69)
gap3 = 0.5; cw3 = (CW - 2 * gap3) / 3
lay = clone_layout(BASE, "Three Points"); t = scratch()
for i in range(3):
    x = MX + i * (cw3 + gap3)
    box(t, x, TOP + 0.1, cw3, 0.045, fill=BLUE, name="Point rule")
    tp(lay, 10 + i, "Point %d" % (i + 1), x, TOP + 0.42, cw3, 1.0, "Point in three words", size=24, bold=True)      # room for two lines, so a long point never runs into its line
    tp(lay, 20 + i, "Line %d" % (i + 1), x, TOP + 1.55, cw3, 1.6, "One short line that proves it.", size=18, color="2B3748")
adopt(t, lay)

# Scorecard: the table itself is on the slide (see scorecard())
lay = clone_layout(BASE, "Scorecard")
tp(lay, 40, "Source", MX, 6.47, CW, 0.26, "Source: document, page", **SRC)

# Cost and Return: the table is on the slide (see cost_table()); what we ask for stands beside it
COST_W = 8.2
lay = clone_layout(BASE, "Cost and Return"); t = scratch()
cx = MX + COST_W + 0.65; cwid = W - MX - cx
c = card(t, cx, TOP, cwid, 3.45, fill=PAPER, line=LINE); c.adjustments[0] = 0.04
text(t, cx + 0.3, TOP + 0.3, cwid - 0.6, 0.3, ["WHAT WE ASK FOR"], size=12, bold=True, color=BLUE)
text(t, cx + 0.3, TOP + 2.0, cwid - 0.6, 0.3, ["MONEY BACK AFTER"], size=12, bold=True, color=BLUE)
adopt(t, lay)
tp(lay, 10, "The ask", cx + 0.3, TOP + 0.65, cwid - 0.6, 1.2, "The money and people we ask for", size=20, bold=True)
tp(lay, 11, "Payback", cx + 0.3, TOP + 2.35, cwid - 0.6, 0.9, "Years and months", size=20, bold=True)
tp(lay, 20, "Note", MX, TOP + 0.45 + 4 * 0.66 + 0.3, COST_W, 0.7, "What the numbers assume, in one line.", size=16, color=MUTED)
tp(lay, 40, "Source", MX, 6.47, CW, 0.26, "Source: document, page", **SRC)

# Compare Options: the table itself is on the sample slide
lay = clone_layout(BASE, "Compare Options")
tp(lay, 40, "Source", MX, 6.47, CW, 0.26, "Source: document, page", **SRC)

# Steps: the table itself is on the slide (see steps_table()). Until V0.99992: four numbered circles, always four steps
lay = clone_layout(BASE, "Steps")

# Next Steps: one blue band for what we need; the next steps are a table on the slide (see next_table())
NEED_H = 1.5
lay = clone_layout(BASE, "Next Steps"); t = scratch()
c = card(t, MX, TOP, CW, NEED_H, fill=BLUE); c.adjustments[0] = 0.06
text(t, MX + 0.35, TOP + 0.2, CW - 0.7, 0.3, ["WHAT WE NEED"], size=12, bold=True, color="CFE2F6")
adopt(t, lay)
tp(lay, 10, "Decision", MX + 0.35, TOP + 0.5, CW - 0.7, 0.85, "The decision we need, in one sentence.", size=24, color="FFFFFF", bold=True, anchor="ctr")


def pic_ph(lay, x, y, w, h):
    el = copy.deepcopy(PIC); el.find(".//p:nvPr/p:ph", NS).set("idx", "50"); sp_tree(lay).append(el); place(el, x, y, w, h)


# Chart: a marked place for a chart the person pastes from Excel, and what the chart shows beside it
lay = clone_layout(BASE, "Chart"); t = scratch()
picture_frame(t, MX, TOP, 7.7, BOT - TOP - 0.15, "Paste your chart from Excel here")
chx = MX + 8.15; chw = W - MX - chx
text(t, chx, TOP + 0.05, chw, 0.3, ["WHAT THE CHART SHOWS"], size=12, bold=True, color=BLUE)
box(t, chx, TOP + 0.42, chw, 0.02, fill=INK, name="Label line")
for i in range(2): box(t, chx, TOP + 0.62 + i * 1.2 + 1.02, chw, 0.012, fill=LINE, name="Divider")
adopt(t, lay)
pic_ph(lay, MX, TOP, 7.7, BOT - TOP - 0.15)
for i in range(3):
    y = TOP + 0.62 + i * 1.2
    tp(lay, 10 + i, "Point %d" % (i + 1), chx, y, chw, 0.42, "What the chart shows", size=18, bold=True)
    tp(lay, 20 + i, "Line %d" % (i + 1), chx, y + 0.44, chw, 0.5, "One short line on why.", size=15, color=MUTED)
tp(lay, 40, "Source", MX, 6.47, CW, 0.26, "Source: document, page", **SRC)

# One Page: the whole story on one slide for a leader. Three blocks at the left, a small table and one blue band at the right.
# The labels of the blocks and the table are written on the slide (see one_page()), because they change with the purpose.
PY, PLW = 1.6, 5.6; PRX = MX + PLW + 0.45; PRW = W - MX - PRX
PBLOCK = ((0.0, 0.95), (1.5, 1.2), (3.3, 1.1))          # each block: where its label starts under PY, and the height of its text
lay = clone_layout(BASE, "One Page"); t = scratch()
place(ph(lay, "title"), MX, 0.6, CW, 0.9); style(ph(lay, "title"), 24, INK, bold=True, anchor="t", bullets=False)
for dy, _ in PBLOCK: box(t, MX, PY + dy + 0.32, PLW, 0.02, fill=INK, name="Label line")
c = card(t, PRX, PY + 3.0, PRW, 2.05, fill=BLUE); c.adjustments[0] = 0.05
adopt(t, lay)
for i, (dy, h) in enumerate(PBLOCK): tp(lay, 10 + i, "Block %d" % (i + 1), MX, PY + dy + 0.45, PLW, h, "Two or three short lines", size=14)
tp(lay, 13, "What we need", PRX + 0.3, PY + 3.55, PRW - 0.6, 1.35, "What we need, with its date", size=16, color="FFFFFF", bold=True)
tp(lay, 40, "Source", MX, 6.47, CW, 0.26, "Source: document, page", **SRC)


def one_page(sl, labels, numbers, need):
    """The labels of a One Page slide: one over each of the three blocks, one over the table, one in the blue band."""
    for (dy, _), lab in zip(PBLOCK, labels): text(sl, MX, PY + dy, PLW, 0.3, [lab.upper()], size=12, bold=True, color=BLUE).name = "Label"
    text(sl, PRX, PY, PRW, 0.3, [numbers.upper()], size=12, bold=True, color=BLUE).name = "Label"
    text(sl, PRX + 0.3, PY + 3.2, PRW - 0.6, 0.3, [need.upper()], size=12, bold=True, color="CFE2F6").name = "Label"


def page_table(sl, kind, rows, heads=None):
    """The small table of a One Page slide. kind: "score" (measure, plan, actual, gap, status), "cost" (a column for each year),
    "choice" (three options, the second one chosen) or "compare" (three equal columns)."""
    kw = dict(row_h=0.4, size=11.5, head_h=0.34, head_size=10)
    if kind == "score":
        body = [[m, p_, [(a, {"bold": True})], g, [(DOT, {"color": BLUE, "bold": True}), (st, {})]] for m, p_, a, g, st in rows]
        return table(sl, PRX, PY + 0.3, PRW, [["Measure", "Plan", "Actual", "Gap", "Status"]] + body, [2.2, 0.75, 0.75, 1.0, PRW - 4.7], aligns="lrrrl", **kw)
    if kind == "cost":
        body = [[r[0]] + [[(v, {"bold": i == len(rows) - 1 or k == len(r) - 2})] for k, v in enumerate(r[1:])] for i, r in enumerate(rows)]
        return table(sl, PRX, PY + 0.3, PRW, [[""] + heads + ["Total"]] + body, [2.7, 0.8, 0.8, 0.8, PRW - 5.1], aligns="lrrrr", **kw)
    w = (PRW - 1.5) / 3
    tb = table(sl, PRX, PY + 0.3, PRW, [[""] + heads] + [[r[0]] + [[(v, {"bold": False})] for v in r[1:]] for r in rows], [1.5, w, w, w], **kw)
    for col in (1, 2, 3):
        for run in tb.cell(0, col).text_frame.paragraphs[0].runs: run.font.color.rgb = rgb(INK)
    if kind == "choice": shade(tb, 2, len(rows) + 1)
    return tb


# Annotated Picture (guides)
lay = clone_layout(BASE, "Annotated Picture"); t = scratch()
picture_frame(t, MX, TOP, 7.6, BOT - TOP - 0.15, "Picture of the screen or part")
pic_ph(lay, MX, TOP, 7.6, BOT - TOP - 0.15)
for i in range(3):
    y = TOP + 0.1 + i * 1.3
    marker(t, MX + 8.05, y, i + 1, STEP[i], d=0.5)
    tp(lay, 10 + i, "Marker %d" % (i + 1), MX + 8.75, y - 0.04, CW - 8.75, 0.5, "What it is", size=20, bold=True)
    tp(lay, 20 + i, "Action %d" % (i + 1), MX + 8.75, y + 0.42, CW - 8.75, 0.6, "What you do with it.", size=16, color=MUTED)
adopt(t, lay)

# Key Step (guides): orange frame and banner
lay = clone_layout(BASE, "Key Step"); t = scratch()
place(ph(lay, "title"), MX, 0.62, 8.6, 1.05)
box(t, 0.1, 0.1, W - 0.2, H - 0.2, line=ORANGE, lw=3.5, name="Key step frame")
b = box(t, 10.75, 0.36, 1.98, 0.44, fill=ORANGE, name="Key step banner")
write(b, ["KEY STEP"], size=12, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
for i in range(4):
    y = TOP + i * 0.84
    card(t, MX, y, 5.6, 0.7, fill="FFFFFF", line=LINE)
    marker(t, MX + 0.17, y + 0.13, i + 1, STEP[i] if i < 3 else BLUE, d=0.44)
    tp(lay, 10 + i, "Command %d" % (i + 1), MX + 0.8, y + 0.05, 4.65, 0.6,
       "Check: the exact result to expect" if i == 3 else "Short command", size=18, bold=True, anchor="ctr")
card(t, MX, TOP + 3.45, 5.6, 0.85, fill=PEACH, line=ORANGE, lw=1.5)
tp(lay, 20, "Do not", MX + 0.3, TOP + 3.5, 5.0, 0.75, "Do not: the mistake that spoils the result.", size=18, anchor="ctr")
picture_frame(t, MX + 6.0, TOP, CW - 6.0, BOT - TOP - 0.15, "Picture of the correct result")
pic_ph(lay, MX + 6.0, TOP, CW - 6.0, BOT - TOP - 0.15)
adopt(t, lay)

keep = {"Cover", "Section", "Statement", "Three Points", "Scorecard", "Compare Options", "Steps", "Cost and Return", "Chart", "One Page",
        "Next Steps", "Annotated Picture", "Key Step", "Title and Content", "Two Content", "Title Only", "Blank"}
for lay in list(master.slide_layouts):
    if lay.name not in keep: master.slide_layouts.remove(lay)
ids = prs.slides._sldIdLst
for sid in list(ids): prs.part.drop_rel(sid.rId); ids.remove(sid)
L = {l.name: l for l in master.slide_layouts}
assert set(L) == keep, set(L) ^ keep


def new(layout, title=None, fill=None):
    sl = prs.slides.add_slide(L[layout])
    if title is not None: sl.shapes.title.text = title
    for p_ in sl.placeholders:
        if fill and p_.placeholder_format.idx in fill: p_.text = fill[p_.placeholder_format.idx]
    if layout not in ("Cover", "Section"):
        for kind in ("ftr", "sldNum"):
            src = ph(sl.slide_layout, kind)
            if src is not None: sp_tree(sl).append(copy.deepcopy(src))
        for p_ in sl.placeholders:
            if "FOOTER" in str(p_.placeholder_format.type): p_.text = "Presentation title"
    return sl


def no_picture(sl, x, y, w, h, label):
    """Samples show a labelled box where the picture goes; the layout keeps the real picture placeholder."""
    for p_ in list(sl.placeholders):
        if "PICTURE" in str(p_.placeholder_format.type): sp_tree(sl).remove(p_._element)
    picture_slot(sl, x, y, w, h, label)


def tint(sl, idx, color):
    for p_ in sl.placeholders:
        if p_.placeholder_format.idx == idx:
            for r in p_.text_frame.paragraphs[0].runs: r.font.color.rgb = rgb(color)


def compare_table(sl, heads, topics, chosen=None, y=None):
    """The table of a Compare Options slide: a column for each option, a row for each topic. chosen: the number of the
    recommended column (1, 2 or 3); it gets a light-blue band and the word RECOMMENDED above it."""
    y = TOP + (0.4 if chosen else 0.1) if y is None else y
    w = (CW - 2.9) / len(heads)
    rows = [[""] + heads] + [[tpc] + [[(v, {"bold": False})] for v in vals] for tpc, vals in topics]
    tb = table(sl, MX, y, CW, rows, [2.9] + [w] * len(heads), row_h=0.72, size=18, head_size=16)
    for c in range(1, len(heads) + 1):
        for run in tb.cell(0, c).text_frame.paragraphs[0].runs: run.font.color.rgb = rgb(INK)
    if chosen:
        shade(tb, chosen, len(rows))
        text(sl, MX + 2.9 + (chosen - 1) * w + 0.1, y - 0.3, w, 0.26, ["RECOMMENDED"], size=11, bold=True, color=BLUE).name = "Recommended mark"
    return tb


def build_samples():
    """The 13 sample slides of the general template, one for each slide pattern. tools/make_variants.py does not call this:
    it imports this file for the layouts and the helpers above, and adds its own slides."""
    SAMPLE = "SAMPLE SLIDE: every word and number on it is a placeholder, not a fact. "

    s = new("Cover", "Presentation title", {1: "One-line subtitle\nPrepared for the audience", 13: "Why this presentation exists, in one sentence."})
    notes(s, SAMPLE + "COVER. A title of 2 to 5 words. Keep both logos exactly as they are. No pictures.")

    s = new("Section", "Section title", {1: "What this part covers, in one line"})
    notes(s, SAMPLE + "SECTION. Only in presentations of more than 8 slides. A title of two to four words.")

    s = new("Statement", "The one thing to remember, in one short sentence.", {2: "One supporting line: the fact that makes it true."})
    notes(s, SAMPLE + "STATEMENT. One big sentence and one supporting line. Nothing else. Use it for the main message, the recommendation, the ask, "
             "or one number that carries the point (the number in the sentence; its plan or last year in the line below).")

    f = {}
    for i in range(3): f[10 + i] = "Point in three words"; f[20 + i] = "One short line that proves it."
    s = new("Three Points", "The headline states the point in one short sentence", f)
    notes(s, SAMPLE + "THREE POINTS. Two or three columns. Each: a few bold words and one short line. Keep them parallel.")

    s = new("Scorecard", "The headline says what the numbers show", {40: "Source: document, page"})
    scorecard(s, [["Measure, unit", "00", "00", "+0%", "00", "As planned"], ["Measure, unit", "00", "00", "+0%", "00", "Ahead of plan"],
                  ["Measure, unit", "00", "00", "\u22120%", "00", "Behind plan"], ["Measure, unit", "00", "00", "+0%", "00", "As planned"]])
    notes(s, SAMPLE + "SCORECARD. Edit this table: one row for each measure, 1 to 6 rows. Use the column names of the source. Delete a column "
             "that has no numbers. The status is a dot and two or three words; amber #C98A1B for the dot and the gap of a measure that is behind.")

    s = new("Compare Options", "Option B gives the most for the least risk", {40: "Source: document, page"})
    compare_table(s, ["Option A", "Option B", "Option C"], [(k, ["value"] * 3) for k in ("Cost", "Time", "Risk", "Result")], chosen=2)
    notes(s, SAMPLE + "COMPARE OPTIONS. Edit this table: two or three options in columns, at most four rows, a few words per cell. The chosen column is "
             "light blue with a blue header, and the word RECOMMENDED stands above it. Move the word and the shading if another column is chosen; "
             "delete the word when the table is not about a choice.")

    s = new("Steps", "Four steps take us from decision to result")
    steps_table(s, ["Owner", "Date", "What happens"], [["Step name", "Owner", "Date", "One short line on what happens."]] * 4)
    notes(s, SAMPLE + "STEPS. Edit this table: one row for each step, in order, 2 to 6 rows. Each: two or three bold words, the owner, the date, one short line.")

    f = {40: "Source: document, page"}
    for i in range(3): f[10 + i] = "What the chart shows"; f[20 + i] = "One short line on why."
    s = new("Chart", "The headline says what the chart shows", f)
    no_picture(s, MX, TOP, 7.7, BOT - TOP - 0.15, "Your own chart from Excel goes here")
    notes(s, SAMPLE + "CHART. The person pastes a real chart from Excel on the left. Never draw or invent a chart. Right: two or three short points on "
             "what the chart shows.")

    s = new("Next Steps", "We need one decision today", {10: "The decision we need, in one sentence."})
    next_table(s, [["Next step in a few words", "Owner", "Date"]] * 3)
    notes(s, SAMPLE + "NEXT STEPS. The last slide. In the blue band: what you need, in one sentence. Below: one to four next steps, each with an owner and a date.")

    f = {}
    for i in range(3): f[10 + i] = "What it is"; f[20 + i] = "What you do with it."
    s = new("Annotated Picture", "Name of the screen or part", f)
    no_picture(s, MX, TOP, 7.6, BOT - TOP - 0.15, "Picture of the real thing (photo or screenshot)")
    for (mx, my), i in zip(((1.5, 2.6), (4.9, 3.0), (7.0, 5.2)), range(3)): marker(s, mx, my, i + 1, STEP[i], d=0.42)
    notes(s, SAMPLE + "ANNOTATED PICTURE (guides). The real picture is large on the left. Add numbered circles like these BESIDE what they point to, "
             "never on top of it, in the colors of the numbers on the right.")

    s = new("Key Step", "Name the step people get wrong", {10: "First short command", 11: "Second short command", 12: "Third short command",
                                                            13: "Check: the exact result to expect", 20: "Do not: the mistake that spoils the result."})
    no_picture(s, MX + 6.0, TOP, CW - 6.0, BOT - TOP - 0.15, "Picture of the result")
    notes(s, SAMPLE + "KEY STEP (the last slide of a guide). Orange is used ONLY here. Four short commands; the last is the check that proves it worked. "
             "The peach box starts with 'Do not:'.")

    s = new("Cost and Return", "The headline says when the money is back", {10: "The money and people we ask for", 11: "Years and months",
                                                                            20: "What the numbers assume, in one line.", 40: "Source: document, page"})
    cost_table(s, ["Year 1", "Year 2", "Year 3"], [[k, "0.0", "0.0", "0.0", "0.0"] for k in ("What we invest, $ million", "People we add", "What it returns, $ million", "Return less investment, $ million")])
    notes(s, SAMPLE + "COST AND RETURN. Edit this table: money and people by year, and the total. Right: what is asked for, and when the money is back. "
             "A number that is missing is marked [ADD], never invented.")

    s = new("One Page", "The headline says the whole message in one sentence", {10: "Two short sentences, with the numbers.", 11: "Three short lines.\nA few bold words, then the proof.\nOne line each.",
                                                                              12: "Three short lines.\nA step in bold, then owner and date.\nOne line each.", 13: "What we need, with its date.", 40: "Source: document, page"})
    one_page(s, ["Where we stand", "Why", "What we do next"], "The numbers", "What we need from you")
    page_table(s, "score", [["Measure, unit", "00", "00", "+0%", "As planned"]] * 4)
    notes(s, SAMPLE + "ONE PAGE. The whole story on one slide, for a leader to read in two minutes. The headline is the message. Keep the label of each "
             "block; a block holds at most three short lines. Edit the small table. The blue band says what is needed.")

    prs.core_properties.title = "Doosan Bobcat presentation template"
    prs.core_properties.author = "Prompt Helper"
    prs.save(OUT)
    print("wrote", OUT, OUT.stat().st_size, "bytes", len(prs.slides._sldIdLst), "slides", len(L), "layouts")


if __name__ == "__main__":
    build_samples()
