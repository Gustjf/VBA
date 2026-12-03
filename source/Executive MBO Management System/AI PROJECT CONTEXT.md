# Executive MBO Management System - AI project context

Read this first, every session. It is written for an AI that has to pick the project up cold.
Updated 3 Dec 2026 (decision 135). Owner: Gust Faragallah. Sponsor: Aaron Redenius.

## 1. What this is, in five lines

- A tool for Doosan Bobcat North America to set, maintain, score and record the yearly MBOs of its executives. It replaces an Excel workbook.
- Today it is a **clickable prototype**: one self-contained HTML file, offline, no libraries. Its job is to sell the idea: Gust shows his director, who shows a VP. The director clicks through it alone.
- The real product (Release 1, due mid-February 2027) is a Tauri desktop app. The prototype's `src/` is written so it can become that app's screens.
- Three admins use it: Aaron, Lexi, Gust. Executives never log in.
- The repo is private. The file holds real executive names, so treat it as internal.

## 2. Where everything is

```
source/Executive MBO Management System/
  AI PROJECT CONTEXT.md        this file: read first
  SHELVED FEATURES.md          features that were built and taken out on purpose, and where they are in the Git history. Read before rebuilding one
  CLAUDE.md                    two lines that point here
  Design Requirements/
    Executive MBO Management System - Requirements V0.1.md   the requirements (G1-G7 are never broken)
    executive-mbo-management-system-grill-notes.md           every decision, numbered 1-135, with its reason. The source of truth for "why".
    Executive MBO Management System - Writing Standard.md    the rules for every word on screen. Read before writing or changing any text.
    QMS_editor_reference.md                        Gust's earlier Tauri app; the pattern Release 1 will follow (108 KB, read only when needed)
  Prototype/
    Executive MBO Management System - Tweaked UI.html        THE FILE TO SHOW. Built. Never edit by hand.
    CODE MAP.md                                    where each thing lives in the code: read before editing code
    build.js                                       node build.js  = run tests, then pack src/ into the HTML file
    src/core.js       data rules (pure; also runs in Node)
    src/app.js        screens (calls core.js for every change)
    src/app.css       look
    src/xlsx.js       HQ Excel export, hand-written .xlsx
    src/failsafe.js   the read-only copy (a page with no program in it)
    src/forms.js      window.MBOForms: the Word file of each executive that Microsoft Forms imports as their self-review form, the zip with all of them, the reader for a results workbook (.xlsx), the list of links
    src/index.html    shell that build.js fills
    src/brand/        the two logo PNGs, never altered
    tests/run-tests.js       421 checks of core, export and read-only copy
    tests/click-through.sh   126 click-through flows in headless Firefox
    tests/shot.sh            one screenshot, optionally after some clicks
    tests/click-through-chromium.js   the same 126 flows in headless Chromium (Playwright), for a machine without Firefox. Reads the flows itself: no bash needed, so it runs on Windows
    tests/motion-check.js    the movement itself (the other checks turn it off), in headless Chromium
    tests/chrome-check.js    19 checks of what only a real browser shows: downloads, data after the tab is closed, real keys, scrollbars, file picker, print
    tests/browser.js         starts the browser for the checks. MBO_BROWSER=chrome runs them in the full Google Chrome program (Linux: under xvfb-run); MBO_BROWSER=edge in the Microsoft Edge installed on the PC. The checks open the page with `url.pathToFileURL`, so they run on Windows (decision 135)
    tests/words-check.js     every word on 45 pages and dialogs, checked for words the writing standard no longer uses
    Retired/                 older builds kept for comparison (V0.33, the charcoal look). Nothing here is rebuilt.
```

`MAP.md` at the repo root lists every file of the whole repo; update its rows when a file is added, moved or removed.

## 3. The loop for any change

1. Read the part of `CODE MAP.md` for the thing you are changing. Do not read `app.js` top to bottom (2,100 lines).
2. Edit files in `Prototype/src/` only.
3. `cd "source/Executive MBO Management System/Prototype" && node build.js` (runs the tests first; stops if one fails).
4. `tests/click-through.sh` (or `node tests/click-through-chromium.js` where there is no Firefox) and, for anything visible, `tests/shot.sh` plus **look at the picture**. The target is a 1080p business laptop (decision 87): check at least 1536x730 (Windows at 125%) and 1280x590 (Windows at 150%), each also with `zoom=125&` (Gust uses a larger size). After a change to anything that moves, opens or closes: `node tests/motion-check.js`.
5. Add a numbered row to the grill notes for any decision. Update `MAP.md` if files changed. Update the counts in this file if tests were added.
6. Commit and push straight to `main` (repo rule; no branches, no pull requests).

Another session sometimes works in the same checkout (Prompt Helper). `git add` only `source/Executive MBO Management System` and the root files you touched; never stage or revert its files.

## 4. Words: get these right or the screens read wrong

| On screen | In code and requirements | Meaning |
|---|---|---|
| **MBO** ("MBO 03") | `goal` | One objective an executive must meet |
| **The MBOs of an executive**; counted as people: "16 executives", "Used by 4 executives" | `form` | One executive's set of MBOs, with a weight each. Never "sheet" on screen (decision 95). `ex(n)` in `app.js` writes the count; it says "sets of MBOs" while one executive has two sets |
| **Standard weight** | `regionWeights`, `regionDefault` | The weight an executive has for an MBO unless a different one is set for that executive |
| **Adjusted weight** | `isFlagged`, `formFlags` | A weight set for one executive that is different from the standard weight. Intended, not a problem: shown in plain gray with the sliders icon, never amber, never "flagged" (decision 98) |
| **CEO Strategic Objective** ("CEO Strategic Objective A") | `goal.theme` | The top of the cascade: an objective of the Doosan Bobcat CEO. Never "CEO MBO": an MBO is what an executive has |
| **Key strategic initiative** | `goal.initiative` | An optional level under a CEO Strategic Objective. It can be empty: the MBO then comes straight from the objective |
| **Private review** | score set `review` | Aaron's scores. Never shown to an executive, never exported |
| Self-evaluation, private review, President final | `item.self`, `item.review`, `item.final` | All three are for one executive, also on a shared MBO (decision 107). Read with `M.scoreOf(state, item, setId)`. Nothing is kept on `goal.scores` |
| **Self-review** (button on an executive's page, Locked and Scoring) | `dlgSelfReview` (the guide, then the email), `pickReplies`, `dlgReplies`; `M.formsQuestions`, `M.setFormLink`, `M.formLink`, `M.formsReplies`, `M.applySelfReply`; `state.msForms.links`; `item.self.result`, `item.self.comment` | Through Microsoft Forms: a form of their own for each executive, made from a Word file by "Quick import"; replies from the results workbook of each form (decision 121). The words are never scores |
| **Who has each MBO** (second tab of the Cascade map) | `viewWho`, `toggleCarrier`, route `#cascade/who` | The grid of executives against cascaded (or shared) MBOs. A click on a place adds or removes the MBO for that executive (decision 109) |
| **Select the executives** (of an MBO) | `M.setCarriers`, `dlgCarriers` | Which executives have a cascaded or shared MBO. A cascaded MBO does not go to everyone. A new executive starts with only the cascaded MBOs that were ticked (`addForm` with `goals`) |
| Cascaded / Shared / Individual | `goal.level` | Gray / Green / White rows, the HQ template's color code |
| Draft, Locked, Scoring, Closed | `meta.phase` | The year's four phases |
| **Reading only** (switch under "View", ribbon on every page) | `reading()`, `ui.view.reading`, `setReading`, `dlgReading`, `readingSays`; it sets `S.viewOnly` | Everything can be read, nothing changed, until an admin turns editing on. Not the demonstration "Shared use" (`ui.viewOnly`), which uses the same rule in the data |
| **Clean view** / **Grid view** | `ui.view.mode` `show` / `data` | The two looks of the same pages (decision 132) |

Gust chose these words on 27 Nov 2026: an executive's set is counted as a person (decision 95), and the top of the cascade is a CEO Strategic Objective (decision 94).

## 5. House rules Gust has set (each has a decision number in the grill notes)

Writing on screen: follow `Design Requirements/Executive MBO Management System - Writing Standard.md` (decision 89). In short:
- Plain, short sentences: at most 20 words for an instruction, 25 for a description. One idea in a sentence. Readers include people with English as a second language. No idioms, no semicolons. (69)
- **No "you", "your", "my", "we".** An instruction starts with its verb. A fact names the thing and its condition. A person is named by name or role: an admin, the executive, the President, HQ. (89)
- **No permission language**: never "allowed", "cannot", "must", "refused", "only an admin". State the fact or the condition: "The year can be locked when the MBOs of every executive add up to 100%". (37)
- A message about a problem has three parts: what happened, the state of the data, what to do. A button names its action. Never "Are you sure?", "OK", "Yes".
- One word for one thing: the word table is section 5 of the standard.
- US spelling (color, gray). Dates "Nov 25, 2026", short "Nov 25". Times "3:49 PM". (74, 81, 82)
- "adds up to 100%", "locked" (not frozen), "used on" (not carried by), "is different from" (not differs).

Look:
- White top bar and white side rail on a pale blue-gray desk. Doosan blue `#005EB8` marks where you are and the one primary action. Deep navy only for a few strong moments (messages, the lock confirmation). **No charcoal, no orange, no gradients, no glow.** (40, 56, 57)
- Green, amber, red are for status only. An adjusted weight is not a status: it is plain gray. Gray / green / white rows are the HQ level code and stay.
- The Doosan and Bobcat logos are never recolored, redrawn or stretched.
- A color legend is pinned under the work area wherever the color code is used. (35)
- Motion is quiet and quick, and only where it tells you something: 0.1 to 0.28 s, 3 to 12 px, nothing bounces, leaving is faster than arriving. Numbers in table cells never count. Typing never waits for a movement. Grid view keeps feedback and drops the staged page arrival. No on/off switch. (84)
- Two views, "Clean view" and "Grid view" (in the code `show` and `data`, `html.mode-data`), plus a size control 90-160%. Everything has to work in both and at every size. (34, names from 132)
- "Reading only": a switch under "View" for a reader who only looks. Each way asks first. While it is on, a blue ribbon on every page says so and has "Turn editing on…", and a reader who tries to type gets an answer. It hides nothing: the private review stays on an admin's pages, and the meeting view is the way to show an executive their MBOs. A new button or field that changes data has to be gone or answer while `reading()` is true: it is, when it goes through `M.canEdit...` and `act()`. (132)

Data shown:
- The 16 executives are **real names and titles** (Gust supplied them; he says the list may not be perfect). MBO text, KPIs and all numbers are **obviously fake** placeholders (lorem ipsum, round numbers). Admins are Aaron, Lexi, Gust. A "Sample data" tag is always visible. (30, 41, 70)
- Scope is North America only: the President of NA, then the NA executives. (32)

Principles from the requirements that are never broken: 100% local, no network (G5); the private review never appears on anything an executive sees or in the export (G6); every change is logged with what, who, when (G7); the HQ Excel export always works (G4).

How Gust works:
- He says "grill me" before big work: ask focused questions with a recommended answer, then build. For small polish he expects you to decide and tell him.
- He wants honest status. Say what was checked and what was not. Never claim it was seen in Edge unless it was.
- He reads results as plain text: lead with the file path and what changed, then what was checked.

## 6. What is real, what is mocked, what is missing

Works for real in the prototype: executives and their MBOs, weights and the 100% rule, standard weights and flags, the four phases, the change log, named versions with compare and restore, undo (40 steps, Ctrl+Z), "agreed with the executive", meeting view, add / rename / delete an executive, select the executives of an MBO, the grid "Who has each MBO", the self-review through Microsoft Forms (a form for each executive from a Word file, the guide, the email with the link, replies from the results workbooks), paste MBOs from Excel (each column says what it is: objective, initiative, KPI, threshold, target, cap), the change log of one executive as a file for Excel, "agreed" that returns when the MBOs are back to what was agreed, HQ Excel download, read-only copy download, data file download and open, a hidden debug mode (Ctrl+9).

Mocked: "Shared use" (what a second admin sees) is a demonstration switch. "Next year" is a dialog only (executives are copied, MBOs are not: decision 107). Scoring is a labeled "Release 2 preview" with typed scores and no formula.

Not built: the Tauri app; a real shared folder and "in use by"; Windows sign-in name (admins are switched by hand); the score formula.

Checked by an AI in headless Chromium, the engine of Edge (decision 92): the three downloads land as files, the data file opens again through the file picker, the meeting view prints to one landscape page (as a PDF), the workbook opens in LibreOffice and openpyxl, and the movement (by script and in frozen frames).

Checked in the full Google Chrome program with its window (decision 108; Chrome for Testing 158 on Linux, the same code as Chrome without the Google branding and updater): all 126 flows at four window setups, the 295 behavior checks, the word check and `tests/chrome-check.js`. Google Chrome is one of the main browsers, with Microsoft Edge; both have the same engine. Run before a release: `MBO_BROWSER=chrome xvfb-run -a node tests/chrome-check.js`.

Never verified by an AI (no access): the page in **Google Chrome or Microsoft Edge on Windows** itself (Windows fonts, a company-managed Chrome with its policies, Ctrl+9 with several tabs open); how the movement feels to the eye at full speed; a sheet of paper from a real printer; the workbook in real Excel.

## 7. Open questions for Gust, Aaron or Lexi

- Does North America need a level between the President and the executives (functions, business units)? Asked 26 Nov, skipped.
- The Excel layout was rebuilt from a column list, not from the real workbook. It must be checked against the full 2026 file (requirements item O6).
- Assumptions built in and not confirmed: "Submission" = self-evaluation and "Review" = President final in the export; forecasts are entered from the Locked phase; what FC10 / FC11 / the 90-100-120 points mean (the hover help states a reading). All are listed under "Built on assumption" in the grill notes.
- Still open from the test users (decision 99). Gust answered two of them: each executive has an own self-evaluation (decision 100), and threshold, target and cap are typed case by case with no factors and no direction switch (decision 105):
  - Answered (decision 107): the private review and the President final are one for each executive, also on a shared MBO.
  - **How is an MBO scored?** Gust: a score runs 0 to 200, most land between 90 and 120 (threshold 90, target 100, cap 120). Then: "I don't understand how this is scored. Add it to the open questions and disregard that change." So nothing was changed: the prototype keeps Impact + Mgmt per MBO and accepts 0 to 1,000. Ask Aaron or Lexi: one number for each MBO, or Impact + Mgmt adding up to it? What are the limits?
  - Next year: are the executives carried over? The preview assumes yes. MBOs are not carried over (Gust).
  - After the lock, one executive objects. Today the whole year moves back to Draft. Is reopening one executive needed, with a reason? (Gust: unsure.)
  - A score is accepted from 0 to 1,000. What is the real limit? (Gust: unsure.)
  - Answered (decision 112): the President final score may be shown to the executive in the meeting view. Still open: should the read-only copy exist for one executive only? (Gust: unsure.)
  - Self-review (decision 121): make one form for real (Quick import of the Word file, color, logo, link) and open its results workbook in the app. Should the executive's words also go into the HQ Excel? They are in the app and in the read-only copy.
- Requirements open items O1-O5 (score rule, Mgmt scale, gap that triggers a talk, the value 400, dates).

## 8. Traps that have already cost time

- **The built HTML is not the source.** Edit `src/`, then `node build.js`.
- **Print rules lose to Grid view (`html.mode-data`) and to a low window.** `html.mode-data ...` and `html.short ...` are more specific than a plain rule inside `@media print`, so a print size must name them too or carry `!important`. Check a printout from 1536x730 and from Data mode, not only from a tall window (decision 110).
- **Check the Locked, Scoring and Closed phases at small windows, not only Draft.** The tables are widest and the top bar's last button is longest there. `tests/chrome-check.js` scans all three at 7 window sizes (decision 115). The top bar and the band of the phase are measured after each drawing (`toptight`, `--stick`): do not give them fixed widths.
- **Copying from a hidden box copies nothing, and the browser still says it worked.** `execCommand('copy')` returned true for a textarea inside a hidden panel in the executive's file. Copy from a box that is on the page, and test with a real Ctrl+V into a field (decision 118).
- **Microsoft Forms cannot be reached from here.** What "Quick import" makes of the Word file, and the headings of a results workbook, are built from Microsoft's description and from workbooks written by openpyxl and by the tests. The first real form is the test. The reader matches a heading on its first words ("Result for MBO 03", "Comment on MBO 03"). `?forms=demo` gives every executive a made-up link.
- **While a dialog is open, the rest of the page is switched off.** A copy taken from an element outside the dialog copies nothing and still reports success. Put the element inside the dialog (`copyRich`), and test with a real Ctrl+V.
- **A check types faster than a person.** `scheduleRender()` draws on the next frame. A check that presses Enter and Escape, or Tab and a digit, with nothing between them acts on the page before it is drawn again and tests nothing real. Wait about 120 ms after a key that moves to another cell (decision 130).
- **A message at the bottom can leave under a click.** It stays while the mouse rests on it (decision 131). Keep that when the message is reworked: a click that arrives after it has left lands on the table row under it.
- **Usability is tested by use, not by reading.** Decisions 130 and 131: reviewers who see only pictures, act by clicks, and write what they expect before each action. A small driver keeps one browser open for each reviewer and counts the clicks. The browser's own hover text (`title`) is not in a picture: the driver has to report it, or every button "has no hover help".
- **A failed flow is not chance until it is rerun by name.** Run the four click-through setups one after the other, read the `BAD` line, and rerun that setup. A flow failed for a real reason once and was taken for load (decision 116).
- **Hover help near the window's edge.** A `data-tip` opens centered and is cut by the edge; give the element `tip-r` or `tip-l`.
- **A button in a table heading prints empty on page 2.** Chrome repeats `thead` on every page but leaves buttons blank there. While `ui.printing`, draw a heading as plain text.
- **Labels in capitals.** A heading or tag styled in capitals would show "MBOs" as "MBOS". `smallS()` in `app.js` keeps the plural s small after every drawing, dialog and lock screen; `th()` in `failsafe.js` does the same. Text inside an SVG is written as it is to be read ("CASCADED MBOs").
- **A result is a number or a few words** (decision 106): threshold, target, cap, last year's actual, FC10, FC11. Read what is typed with `M.parseValue`, never `parseNum`, for these. Do arithmetic on them only after `typeof v === 'number'`.
- **No rule between threshold, target and cap.** Each is typed. Never fill one in from another (decision 105). `M.outOfOrder(goal)` only points out numbers that run in no direction.
- **Saved data shape.** The page keeps its data in the browser (localStorage). If the shape or the labels of the data change, raise `SCHEMA` in `core.js` and the number at the end of `KEY` in `app.js`; otherwise old saved data loads into new code. `M.valid()` must accept what `M.create()` makes (a test checks it).
- **Low windows.** Every laptop is one: `html.short` (under 780 px high after the view size) tightens the side rail, the page heads and the dialogs. A new block in the rail foot or a tall dialog has to be looked at 1280x590.
- **Print.** `beforeprint` sets `ui.printing` and draws the page for landscape paper (`mainW()` returns 1000); `afterprint` draws it for the window again. Column widths for paper are in `viewForm`'s `build`. Check a print with Playwright `page.pdf()` and look at the pages.
- **Small windows.** Tables must fit their room. `viewForm` drops columns step by step; `viewOverview` and `viewMaster` do the same. After any column change, look at 1280x590 at 125% and with the side panel open.
- **Redraw.** `render()` rebuilds the whole page. Anything that must survive a redraw (scroll, focus, an open cell) is handled in `draw()`; inputs and table rows that keep focus carry `data-fk`. A window resize draws the page again, but never while text is being typed.
- **Every change goes through `act()`** in `app.js`, which snapshots for undo, saves, and shows refusals. Call core functions through it, not directly.
- **`ui.viewOnly` / `S.viewOnly`**: the shared-use demonstration turns every edit off in `core.js`. New edit functions must return `null` when `canEditPlan(state)` is false.
- **Wording passes by script** are risky. `goal` and `MBO` appear in code names; only change text inside string literals and re-read the list of changes.
- **Motion and the redraw.** Because `render()` rebuilds the page, a CSS transition on a value has nothing to start from. Movement between two drawings goes through the motion part of `app.js`: mark the element with `mv(el, kind, key, value)` and `motionAfter` starts it from what the last drawing showed. Keys must be different for every element on a page and carry the sheet or MBO id. Page blocks animate with `backwards` only: a block that keeps a transform after it has arrived puts the hover help under the table.
- **A closed panel or dialog leaves as a picture** (`ghostOf`), with ids and `data-*` hooks removed. Style a thing inside a dialog or the panel by class, not by id, or its picture changes shape while it leaves. The real dialog closes at once: never delay `dlg.close()`, the guide puts the cursor in a field right after it.
- **Screenshots can lie about dialogs and animations**: use `still=1`. Headless Firefox ignores `:hover`; the `hover:` step copies hover styles onto the element.

## 9. Sizes right now

`core.js` 1,323 lines, `app.js` 3,256, `app.css` 1,267, `xlsx.js` 378, `failsafe.js` 165, `forms.js` 152. Built file about 516 KB. 421 automated checks, 126 click-through flows, 295 motion and behavior checks, 19 real-browser checks, a word check over 45 pages and dialogs. Sample data: 16 executives, 44 MBOs. Two executives are each without one cascaded MBO (F07 without G06, F16 without G05); one executive is at 95% on purpose (F12).
