#!/usr/bin/env python3
"""Check the built app by driving it in a real browser. Run after every build.

    python tools/test.py

Needs the playwright package and its browser, once:
    pip install playwright
    python -m playwright install chromium

What it checks (it prints PASS or FAIL for each, and exits with an error on any FAIL):
  0 built      the app on disk is exactly what tools/build.py makes from the current source
  1 flow       click through the three screens and More options; the one-tap licence, copy, both downloads, Enter key,
               reset, remembered licence, test mode
  2 prompts    every licence (Premium, Basic, Not sure) x job x question count x route x purpose x time, and every
               "Your style" choice: no broken text, and the scripted sub-variant questions are present
  3 length     the longest possible Basic or Not sure prompt (every choice, the longest style lines, every answer at
               its 100-character limit) stays under 8,000 characters, Copilot Chat's rough limit
  4 steady     tapping any choice never moves a row of buttons, clips no text, never makes two cards overlap or
               a line reach outside its card, and all rows are one height
  5 fit        how far each screen overflows at four real browser-window sizes (information only, never fails)
  6 kept       nothing typed is lost: the licence tap, double-click, reload, switching job, More options, the browser's Back
  7 narrow     snapped to half a screen (960, 768, 683 px wide): no sideways scroll, nothing clipped
  8 keyboard   Tab order follows the screen, arrow keys move within a row of choices, Escape leaves More options
 10 templates  each variant has its own template: the app writes it out as a .pptx with the same contents as the
               one in template/variants/, python-pptx can open it, every box, table row and note holds an instruction, and the
               prompt of that variant names exactly the slides the template holds
  9 safety     a script error shows the red bar (Reload keeps the answers, Start again clears them); the page asks not
               to be translated; the step bar and the tab title say where the person is; a job card shows the same
               look for the keyboard as for the mouse; choices and copying are read out to a screen reader; no
               retired or broken word on any screen, with the whole prompt open; the five lines on the prompt card are
               true of the prompt they stand for

If you cannot install playwright, say so plainly to the owner and list what you could not check.
If you add a "Your style" choice, also give it a branch in exampleReply() in src/app.html: check 2 and 3 pick the
new choice up by themselves, but only a person can see whether the live example changes.
"""
import base64
import datetime
import json
import re
import tempfile
import zipfile
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "Doosan-Bobcat-Prompt-Helper.html").as_uri()
# The page area of a maximised browser, not the screen: the browser's own bars take about 130 px of height.
SIZES = {"1080p screen": (1920, 950), "1080p at 125% scaling": (1536, 730), "1366x768 laptop": (1366, 640), "1080p at 150% scaling": (1280, 600)}
BASIC_LIMIT = 8000
fails = []


def report(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("  " + detail if detail else ""))
    if not ok:
        fails.append(name)


def built():
    sys.path.insert(0, str(ROOT / "tools"))
    import build
    _, html = build.render()
    on_disk = (ROOT / "Doosan-Bobcat-Prompt-Helper.html").read_bytes()
    report("0 built", on_disk == html.encode("utf-8"), "" if on_disk == html.encode("utf-8") else "the app on disk is stale: run python tools/build.py first")


def same_pptx(got, want):
    """"" when the two .pptx files hold the same files with the same contents, in the same order; else what differs."""
    try:
        a, b = zipfile.ZipFile(got), zipfile.ZipFile(want)
        if a.testzip() is not None: return "a damaged entry: %s" % a.testzip()
        if a.namelist() != b.namelist(): return "other files inside"
        diff = [n for n in a.namelist() if a.read(n) != b.read(n)]
        return "" if not diff else "different contents: %s" % diff[:2]
    except Exception as e:
        return "not a readable .pptx: %s" % e


def set_state(pg, tier, job, speed="fast", route="chat", answers=None, style=None, test=True):
    pg.evaluate("""([t,j,s,r,a,y,x]) => { const st = __ph.state; st.test = x; st.tier = t; st.job = j; st.speed = s; st.route = r; st.answers = a || {};
        Object.assign(st.style, {name:'',role:'',tone:'balanced',length:'balanced',shape:'mixed',level:'familiar',push:'once',end:'none'}, y || {});
        __ph.show(2); }""", [tier, job, speed, route, answers, style, test])


def flow(b):
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(APP); pg.evaluate("localStorage.clear()"); pg.reload()
    ok = pg.evaluate("__ph.state.step") == 1 and not pg.locator("#next").is_visible()      # the first screen is the job
    ok = ok and pg.inner_text("#info").strip() == "Made for Microsoft Copilot" and pg.locator("#info img.cp").count() == 1
    pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(500)
    ok = ok and pg.evaluate("__ph.state.step") == 2 and pg.evaluate("__ph.state.tier") == "unsure"
    # "Have these ready" shows Microsoft's file-type icons, each loaded and named
    ok = ok and pg.evaluate("(() => { const i = [...document.querySelectorAll('.have .ft img')]; return i.length === 4 && i.every(x => x.complete && x.naturalWidth > 0 && x.alt); })()")
    ok = ok and pg.evaluate("document.activeElement.id") == "q_topic" and pg.locator("#q_topic").get_attribute("placeholder") is None
    pg.keyboard.type("Dealer network growth options")
    pg.click('.seg[data-seg="tier"] button[data-v="premium"]'); pg.wait_for_timeout(300)      # the licence is one tap
    ok = ok and pg.evaluate("__ph.state.tier") == "premium" and pg.input_value("#q_topic") == "Dealer network growth options"
    # More options is a card of its own: quiet and marked optional until something in it is changed
    ok = ok and pg.evaluate("(() => { const c = document.querySelector('.panel.more'); return !c.classList.contains('set') && c.innerText.includes('Optional') && !document.querySelector('.have').closest('.panel').contains(c) && c.querySelector('.btn').innerText === 'Open'; })()")
    pg.click('.more .btn'); pg.wait_for_timeout(450)                                         # the side door to More options
    ok = ok and pg.evaluate("__ph.state.step") == 4
    pg.fill("#p_name", "Sam"); pg.click('.seg[data-pref="tone"] button[data-v="blunt"]')      # a tap straight after typing
    ok = ok and pg.evaluate("__ph.state.style.tone") == "blunt"
    pg.click('.seg[data-pref="shape"] button[data-v="table"]'); pg.wait_for_timeout(450)
    ok = ok and pg.locator("#ai table").count() == 1
    ok = ok and pg.evaluate("[...document.querySelectorAll('img.cp, img[data-cp]')].every(i => i.complete && i.naturalWidth === 240)")   # the Copilot icon is Microsoft's file, loaded
    pg.click('.seg[data-seg="speed"] button[data-v="full"]')
    ok = ok and pg.evaluate("__ph.state.speed") == "full"
    pg.click("#next"); pg.wait_for_timeout(450)                                               # Done returns to Details
    ok = ok and pg.evaluate("__ph.state.step") == 2 and "Direct" in pg.inner_text(".more") and "Up to 10" in pg.inner_text(".more")
    ok = ok and "About you" in pg.inner_text(".more") and pg.evaluate("document.querySelector('.panel.more').classList.contains('set')") and pg.inner_text(".more .btn") == "Change"
    pg.focus("#q_topic"); pg.keyboard.press("Enter"); pg.wait_for_timeout(450)
    ok = ok and pg.evaluate("__ph.state.step") == 3
    text = pg.evaluate("__ph.promptText()")
    ok = ok and "My name is Sam." in text and "Be blunt." in text and "Dealer network" in text and "up to 7 more" in text and "Premium" in text
    # More options also opens from the Prompt screen, and Done, Back and Escape all return there with the prompt updated
    pg.click("#opts"); pg.wait_for_timeout(500)
    ok = ok and pg.evaluate("__ph.state.step") == 4 and pg.evaluate("document.querySelector('.st.cur').innerText.trim()").endswith("Prompt")
    pg.click('.seg[data-pref="length"] button[data-v="short"]'); pg.click("#next"); pg.wait_for_timeout(500)
    ok = ok and pg.evaluate("__ph.state.step") == 3 and "Keep replies short" in pg.evaluate("__ph.promptText()") and "Short" in pg.get_attribute("#opts", "title") and pg.inner_text("#opts .chip") == "5"
    pg.click("#opts"); pg.wait_for_timeout(500); pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    ok = ok and pg.evaluate("__ph.state.step") == 3
    pg.click("#opts"); pg.wait_for_timeout(500); pg.click("#back"); pg.wait_for_timeout(500)
    ok = ok and pg.evaluate("__ph.state.step") == 3
    pg.click("#opts"); pg.wait_for_timeout(500); pg.reload(); pg.wait_for_timeout(400); pg.click("#next"); pg.wait_for_timeout(500)   # a reload on More options keeps the way back
    ok = ok and pg.evaluate("__ph.state.step") == 3
    text = pg.evaluate("__ph.promptText()")
    # the last screen: the template comes before the prompt, each step says where it goes, and one drawing of the Copilot chat
    # carries the same step numbers at the plus button, the message box and Send
    heads = pg.evaluate("[...document.querySelectorAll('.rs h4')].map(h => h.innerText)")
    ok = ok and heads == ["Open a new Copilot chat", "Choose the best model", "Attach the template to the new Copilot chat", "Paste the prompt into the same Copilot chat", "Send"]
    ok = ok and pg.evaluate("[...document.querySelectorAll('#where .w-call')].map(c => c.querySelector('i').innerText + ' ' + c.querySelector('b').innerText).join()") == "3 The template,4 The prompt,5 Send"
    ok = ok and pg.evaluate("(() => { const a = (q) => document.querySelector(q).getBoundingClientRect(), c = [...document.querySelectorAll('#where .w-call svg')].map(x => x.getBoundingClientRect()); const over = (r, t) => r.left + r.width / 2 >= t.left - 1 && r.left + r.width / 2 <= t.right + 1 && r.bottom <= t.top + 1; return over(c[0], a('#where .w-plus')) && over(c[1], a('#where .w-msg')) && over(c[2], a('#where .w-send')); })()")   # each arrow ends above its target
    ok = ok and pg.evaluate("document.getElementById('tpl').classList.contains('nudge') && !document.getElementById('copy').classList.contains('nudge')")   # the ring starts on the first button
    pg.click("#copy"); pg.wait_for_timeout(200)
    ok = ok and pg.evaluate("navigator.clipboard.readText()") == text and pg.locator(".rs.done").count() == 3 and not pg.evaluate("document.getElementById('tpl').closest('.rs').classList.contains('done')")
    # the template step cannot be missed: marked "Required", a blue button, and the ring moves to it once the prompt is copied
    ok = ok and pg.inner_text("#need") == "Required." and pg.evaluate("(() => { const b = document.getElementById('tpl'); return b.classList.contains('pri') && b.classList.contains('nudge') && b.classList.contains('stay') && b.closest('.rs').innerText.includes('Attach the template'); })()")
    ok = ok and "If the template is not attached, ask me for it first." in text
    with pg.expect_download() as d: pg.click("#tpl")
    ok = ok and pg.evaluate("!document.getElementById('copy').classList.contains('nudge') && document.querySelectorAll('.rs.done').length === 4")   # the ring does not return, and now the template step is ticked
    ok = ok and pg.inner_text("#need") == "Done." and not pg.evaluate("document.getElementById('tpl').classList.contains('nudge')")
    saved = ROOT / "template" / "variants" / "recommendation-15.pptx"
    # the downloaded file has a name that is easy to find, with today's date, and holds exactly the template
    ok = ok and d.value.suggested_filename == "Prompt Helper Template - Recommendation 15 min - %s.pptx" % datetime.date.today().isoformat() and same_pptx(Path(d.value.path()), saved) == ""
    ok = ok and "Prompt Helper Template" in pg.inner_text("#where .w-file") and d.value.suggested_filename in pg.get_attribute("#tpl", "title")
    ok = ok and "The attached template IS the Doosan Bobcat style." in text and ".pptx IS" not in text
    with pg.expect_download() as d: pg.click("#txt")
    ok = ok and d.value.suggested_filename == "Prompt - Presentation.txt"
    pg.wait_for_timeout(450); pg.click("#next"); ok = ok and pg.evaluate("__ph.state.step") == 1 and pg.evaluate("__ph.state.job") is None
    pg.click('.job[data-job="swi"]'); pg.wait_for_timeout(500); pg.click('.more .btn'); pg.wait_for_timeout(450); pg.click("#puReset")
    ok = ok and pg.input_value("#p_name") == "" and pg.evaluate("__ph.state.style.tone") == "balanced" and pg.evaluate("__ph.state.speed") == "fast"
    pg.reload(); ok = ok and pg.evaluate("__ph.state.tier") == "premium"                      # the licence is remembered
    # test mode: off by default (no route switch), on after three clicks on the version number
    pg.evaluate("() => { __ph.state.job = 'deck'; __ph.show(2); }")
    ok = ok and pg.locator('.seg[data-seg="route"]').count() == 0
    pg.click("#ver", click_count=3); pg.wait_for_timeout(200)
    ok = ok and pg.locator('.seg[data-seg="route"]').count() == 1 and "test" in pg.inner_text("#ver")
    pg.click("#ver", click_count=3); pg.wait_for_timeout(200)
    ok = ok and pg.locator('.seg[data-seg="route"]').count() == 0
    report("1 flow", ok and not errors, "; ".join(errors))
    ctx.close()


TIERS = ("premium", "basic", "unsure")


def prompts(b):
    pg = b.new_page(); pg.goto(APP); pg.evaluate("localStorage.clear()"); pg.reload()
    bad, count, longest = [], 0, 0
    patterns = [r"\bthe the\b", r"\ba a\b", r"undefined", r"NaN", r"\{\{", r"  +\S", r"\.\.", r" ,", r"::", r";\s*;", r"\bdeck\b", r" \.(?!pptx)"]
    spec = json.loads((ROOT / "src" / "variants.json").read_text(encoding="utf-8"))      # every purpose and every length the app offers
    kinds, lives = tuple(spec["deck"]), tuple(spec["times"])
    offered = pg.evaluate("['kind', 'live'].map(k => __ph.JOBS[0].qs.find(q => q.k === k).o.map(o => o[1]))")
    if sorted(offered[0]) != sorted(kinds) or sorted(offered[1]) != sorted(lives): bad.append("the choices on Details are not the purposes and lengths of src/variants.json")
    for tier in TIERS:
        for job in ("deck", "swi", "test"):
            for speed in ("fast", "full"):
                for route in (("chat", "ppt", "cowork") if tier == "premium" and job != "test" else ("chat",)):
                    for kind in (kinds if job == "deck" else (None,)):
                        for live in (lives if job == "deck" else (None,)):
                            set_state(pg, tier, job, speed, route)
                            if kind: pg.evaluate("([k,l]) => { __ph.state.answers.kind = k; __ph.state.answers.live = l; }", [kind, live])
                            text = pg.evaluate("__ph.promptText()"); count += 1
                            found = [pat for pat in patterns if re.search(pat, text)]
                            # every variant carries its scripted sub-variant questions, each with a "you decide" way out
                            if job == "test": want = text.count("\nQuestion ") == 2 and text.count("Not sure: you decide") == 2
                            else: want = text.count("\nQuestion ") == 3 and text.count("Not sure: you decide") == (2 if speed == "fast" else 3)
                            if not want or "Begin with Step 1" not in text or "## How this chat goes" not in text: found.append("sub-variant questions or chat order missing")
                            # the questions carry nothing to hide: what each answer changes is a separate list of six lines in Step 3
                            keys = re.findall(r"^- ([12][abc]): \S", text, re.M)
                            if "->" in text or keys != ["1a", "1b", "1c", "2a", "2b", "2c"] or text.index("- 1a: ") < text.index("## Step 3"): found.append("the list of what each answer changes is wrong")
                            for pat in found:
                                m = re.search(pat, text)
                                bad.append("%s/%s/%s/%s: %r" % (tier, job, speed, route, text[max(0, m.start() - 30):m.end() + 20] if m else pat))
    # a blank answer is asked for before Question 1; with every answer given, the prompt does not mention it
    for job, full in (("deck", {"topic": "T", "audience": "A", "goal": "G"}), ("swi", {"subject": "S", "critical": "C"}), ("test", {"plan": "P", "who": "W", "want": "D"})):
        for answers, want in (({}, True), (full, False)):
            set_state(pg, "unsure", job, "fast", "chat", answers)
            text = pg.evaluate("__ph.promptText()"); count += 1
            if ("Before Question 1, ask me" in text) != want or ("[not given: ask me]\n" in text) != want: bad.append("%s: the line about blank answers is wrong (answers given: %s)" % (job, not want))
    # reaching the last screen without the Details screen must still give complete choices
    for job in ("deck", "swi", "test"):
        pg.evaluate("(j) => { const st = __ph.state; st.tier = 'premium'; st.job = j; st.answers = {}; __ph.show(3); }", job)
        text = pg.evaluate("__ph.promptText()"); tags = pg.inner_text("#tags"); count += 1
        if "undefined" in tags or re.search(r"(Purpose|Time to present|Who will use the guide|Pictures|How strict the review should be): \[not given", text):
            bad.append("%s: a choice is missing on the last screen (tags: %s)" % (job, tags.replace("\n", " ")))
    # every "Your style" choice, one at a time, on one prompt of each job
    for q in pg.evaluate("__ph.PREFS.map(q => [q.k, q.o.map(o => o[0])])"):
        for value in q[1]:
            for job in ("deck", "swi", "test"):
                set_state(pg, "premium", job, "fast", "chat", None, {q[0]: value, "name": "Sam", "role": "Analyst"})
                text = pg.evaluate("__ph.promptText()"); count += 1
                for pat in patterns:
                    m = re.search(pat, text)
                    if m: bad.append("style %s=%s/%s: %r" % (q[0], value, job, text[max(0, m.start() - 30):m.end() + 20]))
    report("2 prompts", not bad, "%d variants checked" % count + ("; first problem: " + bad[0] if bad else ""))
    # the true longest prompt a Copilot Chat user can get (licence Basic or "Not sure"): every combination of choices,
    # the longest line of every style question, and every typed answer at the limit the input boxes enforce
    longest = pg.evaluate("""() => {
        const st = __ph.state; st.test = false; st.route = 'chat';
        const style = { name: 'N'.repeat(40), role: 'R'.repeat(60) };
        for (const q of __ph.PREFS) style[q.k] = q.o.slice().sort((a, b) => b[3].length - a[3].length)[0][0];
        Object.assign(st.style, style);
        let max = 0, where = '';
        for (const tier of ['basic', 'unsure']) for (const job of __ph.JOBS) for (const speed of ['fast', 'full']) {
            const picks = job.qs.filter(q => q.t === 'pick'), texts = job.qs.filter(q => q.t !== 'pick');
            const walk = (i, answers) => {
                if (i === picks.length) {
                    for (const q of texts) answers[q.k] = 'x'.repeat(100);
                    st.tier = tier; st.job = job.id; st.speed = speed; st.answers = answers; __ph.show(2);
                    const n = __ph.promptText().length;
                    if (n > max) { max = n; where = job.title + ', ' + tier + ', ' + speed; }
                    return;
                }
                for (const o of picks[i].o) walk(i + 1, Object.assign({}, answers, { [picks[i].k]: o[1] }));
            };
            walk(0, {});
        }
        return [max, where];
    }""")
    report("3 length", longest[0] < BASIC_LIMIT, "longest possible Basic or Not sure prompt: %d of %d characters (%s)" % (longest[0], BASIC_LIMIT, longest[1]))
    pg.close()


POS = "() => [...document.querySelectorAll('.screen.on .seg')].map(s => { const r = s.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height), s.classList.contains('two')]; })"
CLIP = "() => [...document.querySelectorAll('.screen.on .pq-h span, .screen.on .f.pick .eg, .screen.on .hint, .screen.on .seg button')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)"
# The drawing of the Copilot chat: no words cut off, and no label running into the label beside it.
ART = """() => { const out = [], w = document.querySelector('.screen.on #where'); if (!w || !w.offsetHeight) return out;
  for (const e of w.querySelectorAll('.w-msg, .w-file, .w-call small, .w-call .t, .w-bar b')) if (e.scrollWidth > e.clientWidth + 1) out.push('drawing: cut off: ' + e.textContent);
  const c = [...w.querySelectorAll('.w-call .t, .w-call small')].filter(e => e.offsetWidth).map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e.textContent, r.getBoundingClientRect()]; });
  for (let i = 0; i < c.length; i++) for (let k = i + 1; k < c.length; k++) { const a = c[i][1], b = c[k][1];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push('drawing: "' + c[i][0] + '" runs into "' + c[k][0] + '"'); }
  return out; }"""


# Two cards side by side must never overlap, and nothing inside a card may reach outside its column.
OVER = """() => { const out = [];
  for (const g of document.querySelectorAll('.screen.on .two, .screen.on .pgrid, .screen.on .jobs')) { const k = [...g.children];
    for (const a of k) { const ra = a.getBoundingClientRect(), rg = g.getBoundingClientRect();
      if (ra.right > rg.right + 1 || ra.left < rg.left - 1) out.push('outside the grid: ' + a.className);
      for (const e of a.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).position !== 'absolute' && (r.right > ra.right + 1 || r.left < ra.left - 1)) { out.push('outside its column: ' + (e.id || e.className || e.tagName)); break; } }
      for (const c of k) if (c !== a) { const rc = c.getBoundingClientRect(); if (ra.left < rc.right - 1 && rc.left < ra.right - 1 && ra.top < rc.bottom - 1 && rc.top < ra.bottom - 1) out.push('overlap: ' + a.className + ' / ' + c.className); } } }
  return [...new Set(out)]; }"""


def steady(b):
    for label, (w, h) in SIZES.items():
        pg = b.new_page(viewport={"width": w, "height": h}); pg.goto(APP); pg.evaluate("localStorage.clear()"); pg.reload()
        moved, clipped, heights, tall = [], set(), set(), {}

        def sweep(name, skip=""):
            base = pg.evaluate(POS)
            heights.update(x[1] for x in base)
            for i in range(len(base)):
                seg = pg.locator(".screen.on .seg").nth(i)
                if skip and seg.get_attribute("data-seg") == skip: continue
                buttons = seg.locator("button")
                for k in range(buttons.count()):
                    buttons.nth(k).click(); pg.wait_for_timeout(380)
                    now = pg.evaluate(POS)
                    if now != base: moved.append("%s: %s" % (name, buttons.nth(k).inner_text())); base = now
                    clipped.update(pg.evaluate(CLIP)); clipped.update(name + ": " + x for x in pg.evaluate(OVER))

        pg.wait_for_timeout(300); tall["job"] = pg.evaluate("document.documentElement.scrollHeight")
        for job in ("deck", "swi", "test"):
            set_state(pg, "unsure", job, test=False); pg.wait_for_timeout(800)      # what a colleague sees; the licence row is swept too
            tall["details " + job] = pg.evaluate("document.documentElement.scrollHeight"); sweep(job)
            set_state(pg, "premium", job, test=True); pg.wait_for_timeout(800)      # the owner's test mode, with the route row
            tall["details " + job] = max(tall["details " + job], pg.evaluate("document.documentElement.scrollHeight")); sweep("test mode " + job, skip="tier")
        pg.evaluate("__ph.show(4)"); pg.wait_for_timeout(800)
        tall["options"] = pg.evaluate("document.documentElement.scrollHeight"); sweep("options")
        # the longest live example (a table, detailed, with every extra) must scroll inside its bubble, not the page
        pg.evaluate("() => { Object.assign(__ph.state.style, {tone:'gentle',length:'thorough',shape:'table',level:'new',push:'hard',end:'next'}); __ph.show(2); __ph.show(4); }"); pg.wait_for_timeout(800)
        tall["options"] = max(tall["options"], pg.evaluate("document.documentElement.scrollHeight"))
        for tier in TIERS:
            pg.evaluate("(t) => { __ph.state.test = false; __ph.state.tier = t; __ph.state.job = 'deck'; __ph.show(2); __ph.show(3); }", tier); pg.wait_for_timeout(500)
            tall["prompt"] = max(tall.get("prompt", 0), pg.evaluate("document.documentElement.scrollHeight"))
            clipped.update(pg.evaluate(ART)); clipped.update("prompt: " + x for x in pg.evaluate(OVER))
        report("4 steady, " + label, not moved and not clipped and len(heights) == 1,
               "moved: %s; clipped: %s; row heights: %s" % (moved[:3], sorted(clipped)[:3], sorted(heights)))
        vh = pg.evaluate("innerHeight")
        print("      5 fit, %s: " % label + ", ".join("%s %+d" % (k, v - vh) for k, v in tall.items()) + "   (0 = fits, +n = scrolls n px)")
        pg.close()


def kept(b):
    ctx = b.new_context(viewport={"width": 1536, "height": 730}); pg = ctx.new_page()
    pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()
    pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(600)
    pg.fill("#q_topic", "Dealer growth"); pg.click('.seg[data-ans="live"] button[data-v="30 minutes"]')
    pg.click('.seg[data-seg="tier"] button[data-v="basic"]'); pg.wait_for_timeout(300)
    ok = pg.input_value("#q_topic") == "Dealer growth"                         # choosing the licence keeps what was typed
    pg.dblclick("#next"); pg.wait_for_timeout(600)
    ok = ok and pg.evaluate("__ph.state.step") == 3 and pg.evaluate("__ph.state.answers.topic") == "Dealer growth"   # a double-click acts once
    pg.reload(); pg.wait_for_timeout(400)                                      # a reload resumes where you were
    ok = ok and pg.evaluate("__ph.state.step") == 3 and "Dealer growth" in pg.evaluate("__ph.promptText()")
    pg.go_back(); pg.wait_for_timeout(500)                                     # the browser's Back is one screen back
    ok = ok and pg.evaluate("__ph.state.step") == 2 and pg.input_value("#q_topic") == "Dealer growth"
    pg.click("#back"); pg.wait_for_timeout(600); pg.click('.job[data-job="swi"]'); pg.wait_for_timeout(600)
    pg.click("#back"); pg.wait_for_timeout(600); pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(600)
    ok = ok and pg.input_value("#q_topic") == "Dealer growth" and pg.evaluate("__ph.state.answers.live") == "30 minutes"   # each job keeps its answers
    pg.click('.more .btn'); pg.wait_for_timeout(600); pg.click("#back"); pg.wait_for_timeout(600)
    ok = ok and pg.evaluate("__ph.state.step") == 2 and pg.input_value("#q_topic") == "Dealer growth"                     # More options returns to Details
    pg.click("#next"); pg.wait_for_timeout(600); pg.click("#next"); pg.wait_for_timeout(600)                               # Start another
    pg.click('.job[data-job="deck"]'); pg.wait_for_timeout(600)
    ok = ok and pg.input_value("#q_topic") == "Dealer growth"
    report("6 kept", ok)
    ctx.close()


def narrow(b):
    problems = []
    for w, h in ((960, 950), (768, 730), (683, 640)):
        pg = b.new_page(viewport={"width": w, "height": h}); pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()
        for step in (1, 2, 4, 3):
            if step == 2: set_state(pg, "premium", "deck")
            if step == 4: pg.evaluate("__ph.show(4)")
            if step == 3: pg.evaluate("__ph.show(3)")
            pg.wait_for_timeout(500)
            side = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
            if side > 0: problems.append("%dpx wide, screen %d: %dpx of sideways scroll" % (w, step, side))
            cut = pg.evaluate("""() => [...document.querySelectorAll('.screen.on .pq-h span, .screen.on .f.pick .eg, .screen.on .hint, .screen.on .seg button, .screen.on .btn, .nav .btn, .st.cur')]
                .filter(e => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1)).map(e => e.textContent.trim().slice(0, 30))""")
            if cut: problems.append("%dpx wide, screen %d: clipped %s" % (w, step, cut[:3]))
            over = pg.evaluate(OVER) + pg.evaluate(ART)
            if over: problems.append("%dpx wide, screen %d: %s" % (w, step, over[:3]))
        if not pg.evaluate("(() => { const r = document.querySelector('.ver').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()"):
            problems.append("%dpx wide: the version number is off-screen" % w)
        pg.close()
    report("7 narrow", not problems, "; ".join(problems[:4]))


def keyboard(b):
    pg = b.new_page(viewport={"width": 1536, "height": 730}); pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()
    pg.focus('.job[data-job="deck"]'); pg.keyboard.press("Enter"); pg.wait_for_timeout(600)
    ok = pg.evaluate("__ph.state.step") == 2 and pg.evaluate("document.activeElement.id") == "q_topic"
    pg.focus('.seg[data-seg="tier"] button.on'); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(400)   # arrows move within a row of choices
    ok = ok and pg.evaluate("__ph.state.tier") == "basic" and pg.evaluate("document.activeElement.getAttribute('data-v')") == "basic"
    pg.click('.more .btn'); pg.wait_for_timeout(600)
    ok = ok and pg.evaluate("__ph.state.step") == 4 and pg.evaluate("document.activeElement.tagName") == "H1"
    pg.keyboard.press("Tab"); first = pg.evaluate("document.activeElement.id")
    pg.keyboard.press("Tab"); second = pg.evaluate("document.activeElement.id")
    ok = ok and first == "p_name" and second == "p_role"                       # the name fields are top-left, so they come first
    pg.keyboard.press("Tab"); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(400)
    ok = ok and pg.evaluate("__ph.state.speed") == "full" and pg.evaluate("document.activeElement.classList.contains('on')")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(600)                      # Escape leaves More options
    ok = ok and pg.evaluate("__ph.state.step") == 2
    report("8 keyboard", ok, "" if ok else "first two Tab stops on More options: %s, %s" % (first, second))
    pg.close()


def safety(b):
    """What a person sees when something goes wrong, what a screen reader hears, and every word on screen."""
    ctx = b.new_context(viewport={"width": 1536, "height": 730}); ctx.grant_permissions(["clipboard-read", "clipboard-write"]); pg = ctx.new_page()
    pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()
    why = []

    def need(ok, what):
        if not ok: why.append(what)

    need(pg.evaluate("document.documentElement.getAttribute('translate') === 'no' && !!document.querySelector('meta[name=google][content=notranslate]') && !!document.querySelector('noscript')"), "translate or noscript")
    need(pg.evaluate("[...document.querySelectorAll('.st')].map(x => x.disabled + '/' + x.getAttribute('aria-current')).join()") == "false/step,true/null,true/null", "step bar on the first screen")
    need(pg.title().startswith("Job |"), "title on the first screen")
    need(pg.evaluate("(() => { const i = document.querySelector('.app img.mark'); return !!i && i.complete && i.naturalWidth === 240 && i.offsetWidth === i.offsetHeight; })()"), "the Copilot icon beside the app's name")
    pg.wait_for_timeout(300); pg.keyboard.press("Tab")                         # the keyboard gets the look the mouse gets
    for _ in range(6):
        if pg.evaluate("document.activeElement.classList.contains('job')"): break
        pg.keyboard.press("Tab")
    pg.wait_for_timeout(400)
    need(pg.evaluate("document.activeElement.matches('.job:focus-visible') && getComputedStyle(document.activeElement).borderTopColor === 'rgb(159, 189, 224)'"), "a job card with the keyboard on it")
    need(pg.evaluate("document.activeElement.getAttribute('data-job')") == "deck", "the first Tab stop after the heading is not the first job")
    pg.keyboard.press("Enter"); pg.wait_for_timeout(600)
    need(pg.title().startswith("Details |") and pg.evaluate("[...document.querySelectorAll('.st')].map(x => x.disabled).join()") == "false,false,true", "title or step bar on Details")
    pg.fill("#q_topic", "Dealer growth")
    pg.click('.seg[data-seg="tier"] button[data-v="basic"]'); pg.wait_for_timeout(300)
    need(pg.inner_text("#say") == "Copilot uses only what you attach.", "the licence choice is not read out")
    pg.click('.seg[data-ans="aim"] button[data-v="report"]'); pg.wait_for_timeout(300)
    need(pg.inner_text("#say") == "You share findings." and pg.locator('.seg[data-ans="kind"] button').count() == 4 and pg.evaluate("__ph.state.answers.kind") == "Findings from analysis", "the purpose does not change the kinds on offer")
    pg.click('.seg[data-ans="kind"] button[data-v="An update"]'); pg.wait_for_timeout(300)
    need(pg.inner_text("#say") == "You report progress.", "a choice on Details is not read out")
    pg.click("#next"); pg.wait_for_timeout(600); pg.click("#copy"); pg.wait_for_timeout(300)
    need(pg.inner_text("#say") == "Copied. Now paste it" and pg.title().startswith("Prompt |"), "copying is not read out")
    # the card beside the steps says in five plain lines what the prompt tells Copilot; each line must be true of the prompt it stands for
    proof = {"Find the facts in your emails and files first": "search my work content", "Use only the files you attach": "Use only what I attach or paste", "Find the facts in your files, if Copilot can": "Can you search my work emails and files?",
             "Ask you 3 short questions, one at a time": "Ask me these 3 questions", "Ask you up to 10 questions, then show the slide plan": "show me the slide plan", "Fill in the ready slides of the company template": "are already in the template, in this order",
             "Put one clear point on each slide": "One slide, one point", "Fill in the ready page of the company template": "is already in the template", "Put the whole story on one page": "ONE slide", "Write short steps, with a place for each picture": "leave its placeholder empty", "Never invent a fact: mark what is missing": "[ADD: what is missing]",
             "Compare your plan with your emails and files": "Check my plan against the record", "Read only the plan you give": "Use only what I attach or paste", "Read your plan, and search your files if Copilot can": "Can you search my work emails and files?",
             "Ask you 2 short questions first, one at a time": "Ask me these 2 questions", "Find the 5 weakest points, and how to fix each": "The 5 weakest points", "Give the 7 hardest questions, each with an answer": "The 7 hardest questions", "Practice the hard questions with you": "Practice round"}
    used = set()
    for tier in TIERS:
        for job in ("deck", "swi", "test"):
            for speed, live in [(s, l) for s in ("fast", "full") for l in ((None, "One page") if job == "deck" else (None,))]:      # a presentation: also its one-page length
                pg.evaluate("([t,j,s,l]) => { const st = __ph.state; st.test = false; st.tier = t; st.job = j; st.speed = s; st.answers = Object.assign({}, st.saved[j] || {}); if (l) st.answers.live = l; else delete st.answers.live; __ph.show(3); }", [tier, job, speed, live])
                lines = pg.evaluate("[...document.querySelectorAll('#tells li')].map(l => l.innerText.trim())"); text = pg.evaluate("__ph.promptText()")
                need(len(lines) == 5 and all(l in proof and proof[l] in text for l in lines), "the list on the prompt card does not match the prompt: %s %s %s %s" % (tier, job, speed, lines))
                used.update(lines)
    need(used == set(proof), "a line of the prompt card was never shown or has no proof")
    need(pg.evaluate("(() => { const b = document.getElementById('more'), pre = document.getElementById('pre'), ul = document.getElementById('tells'); const a = [pre.offsetHeight === 0 && ul.offsetHeight > 0 && b.getAttribute('aria-expanded') === 'false']; b.click(); a.push(pre.offsetHeight > 0 && ul.offsetHeight === 0 && b.getAttribute('aria-expanded') === 'true' && pre.textContent.includes('Begin with Step 1')); b.click(); a.push(pre.offsetHeight === 0); return a.every(Boolean); })()"), "Show the whole prompt does not swap the list for the prompt")
    pg.evaluate("() => { const st = __ph.state; st.speed = 'fast'; st.tier = 'basic'; }")
    # every word on every screen, with the words only a screen reader or a hover shows
    WORDS = "() => [...document.querySelectorAll('.top, .screen.on, .nav')].map(e => e.innerText + ' ' + [...e.querySelectorAll('[alt],[title],[aria-label]')].map(x => (x.alt || '') + ' ' + (x.title || '') + ' ' + (x.getAttribute('aria-label') || '')).join(' ')).join(' ')"
    seen = 0
    for tier in TIERS:
        for job in ("deck", "swi", "test"):
            for step in (1, 2, 4, 3):
                pg.evaluate("([t,j,n]) => { const st = __ph.state; st.test = false; st.tier = t; st.job = j; st.answers = st.saved[j] || {}; __ph.show(n); if (n === 3) document.getElementById('more').click(); }", [tier, job, step])
                text = pg.evaluate(WORDS); seen += 1
                m = re.search(r"\bdeck\b|undefined|NaN|\{\{|\[object|Not a Microsoft|null\b", text)
                if m: why.append("screen %d, %s, %s: %r" % (step, tier, job, text[max(0, m.start() - 30):m.end() + 20]))
    # a script error shows the red bar; Reload keeps the answers; Start again clears them
    pg.evaluate("() => { __ph.state.job = 'deck'; __ph.state.answers = __ph.state.saved.deck; __ph.show(2); }")
    pg.evaluate("setTimeout(() => { throw new Error('test') }, 0)"); pg.wait_for_timeout(300)
    need(pg.locator("#crash").is_visible() and pg.locator("#crash button").count() == 2, "no red bar after an error")
    pg.evaluate("setTimeout(() => { throw new Error('again') }, 0)"); pg.wait_for_timeout(300)
    need(pg.locator("#crash").count() == 1, "two red bars")
    pg.click("#crash button >> nth=0"); pg.wait_for_timeout(600)
    need(pg.locator("#crash").count() == 0 and pg.evaluate("__ph.state.step") == 2 and pg.input_value("#q_topic") == "Dealer growth", "Reload lost the answers")
    pg.evaluate("setTimeout(() => { throw new Error('test') }, 0)"); pg.wait_for_timeout(300)
    pg.click("#crash button >> nth=1"); pg.wait_for_timeout(600)
    need(pg.locator("#crash").count() == 0 and pg.evaluate("__ph.state.step") == 1 and pg.evaluate("Object.keys(__ph.state.saved).length") == 0, "Start again did not start again")
    report("9 safety", not why, "%d screens read" % seen + ("; " + "; ".join(why[:3]) if why else ""))
    ctx.close()


def templates(b):
    """Each variant has its own template: the app writes it out as a .pptx that is the same as the one tools/make_variants.py
    built, PowerPoint's own library can open it, and the prompt of that variant names exactly the slides it holds."""
    spec = json.loads((ROOT / "src" / "variants.json").read_text(encoding="utf-8"))
    pg = b.new_page(); pg.goto(APP); pg.evaluate("localStorage.clear(); sessionStorage.clear()"); pg.reload()
    why, names, tmp = [], set(), Path(tempfile.mkdtemp())
    try:
        from pptx import Presentation
    except ImportError:
        Presentation = None
    cases = [("deck", kind, time) for kind in spec["deck"] for time in spec["times"]] + [("swi", None, None)]
    for job, kind, time in cases:
        for tier in ("premium", "unsure"):
            pg.evaluate("([j,k,l,t]) => { const st = __ph.state; st.test = false; st.tier = t; st.job = j; st.speed = 'fast'; st.answers = k ? {kind:k, live:l} : {}; __ph.show(2); }", [job, kind, time, tier])
            got = pg.evaluate("__ph.template()"); text = pg.evaluate("__ph.promptText()")
            key = spec["guide"]["file"] if job == "swi" else "%s-%s" % (spec["deck"][kind]["file"], spec["times"][time])
            want = ROOT / "template" / "variants" / (key + ".pptx")
            if got["key"] != key: why.append("%s %s: the app picks the template %s, not %s" % (kind, time, got["key"], key)); continue
            f = tmp / (key + ".pptx"); f.write_bytes(base64.b64decode(got["b64"])); names.add(got["name"])
            diff = same_pptx(f, want)
            if diff: why.append("%s: %s" % (key, diff)); continue
            layouts = [p[0] for p in spec["guide"]["slides"]] if job == "swi" else [spec["deck"][kind]["parts"][p][0] for p in spec["deck"][kind][time]]
            cover = [] if time == "One page" else ["Cover"]          # the one-page summary is a single slide with no cover
            block = text[text.index("- Cover:" if cover else "- One Page:"):text.index("Then change the")]
            told = [l[2:].split(":")[0].split(",")[0] for l in block.splitlines() if l.startswith("- ")]
            if told != cover + layouts: why.append("%s, %s: the prompt names the slides %s" % (key, tier, told))
            if Presentation:
                prs = Presentation(str(f)); inside = [sl.slide_layout.name for sl in prs.slides]
                if inside != (cover if job == "deck" else ["Cover"]) + layouts: why.append("%s: the template holds the slides %s" % (key, inside))
                for n, sl in enumerate(prs.slides):
                    boxes = [sh.text_frame.text for sh in sl.placeholders if sh.has_text_frame and "PICTURE" not in str(sh.placeholder_format.type) and "SLIDE_NUMBER" not in str(sh.placeholder_format.type)]
                    if any(not t.strip() for t in boxes) or (sl.slide_layout.name != "Section" and any("[" not in t for t in boxes)) or "[" not in sl.notes_slide.notes_text_frame.text:
                        why.append("%s, slide %d: a box or the notes have no instruction in [square brackets]" % (key, n + 1))
                    for sh in sl.shapes:          # a table is drawn on its slide: every row under its header must hold an instruction too
                        if sh.has_table and any("[" not in "".join(c.text_frame.text for c in row.cells) for row in list(sh.table.rows)[1:]):
                            why.append("%s, slide %d: a table row has no instruction in [square brackets]" % (key, n + 1))
    if len(names) != len(cases): why.append("two variants give the downloaded file the same name")
    if len(list((ROOT / "template" / "variants").glob("*.pptx"))) != len(cases): why.append("template/variants/ holds a file that belongs to no variant, or one is missing")
    pg.evaluate("() => { __ph.state.job = 'test'; __ph.show(2); __ph.show(3); }")
    if pg.locator("#tpl").count(): why.append("Test My Plan offers a template")
    report("10 templates", not why, "%d templates written by the app and compared" % len(cases) + ("" if Presentation else "; python-pptx is not installed, so they were not opened") + ("; " + "; ".join(why[:3]) if why else ""))
    pg.close()


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit("playwright is not installed. See the top of this file. Tell the owner the app was NOT tested.")
    if not (ROOT / "Doosan-Bobcat-Prompt-Helper.html").exists():
        raise SystemExit("build first: python tools/build.py")
    with sync_playwright() as p:
        b = p.chromium.launch()
        built(); flow(b); prompts(b); steady(b); kept(b); narrow(b); keyboard(b); safety(b); templates(b)
        b.close()
    print("\n" + ("ALL CHECKS PASSED" if not fails else "FAILED: " + ", ".join(fails)))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
