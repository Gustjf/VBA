# QMS_editor_reference.md

Reference synopsis of the **Document Control Editor** (called **QMS Editor** up to V3.46). Written 23 Nov 2026 from the source at V3.5 (`3.5.0`) in OneDrive `Desktop/Dev/Document Control Editor`. Purpose: an addendum for the Doosan Bobcat Executive MBO Management System project, complete enough that another AI can rebuild the application's function, look and working method.

How to read it: Part A describes everything. Part B holds the smaller source files word for word (styles, shell, bridge, document class, template, configuration). The two large JavaScript files (`ui/app.js`, about 1,800 lines; `ui/core.js`, about 1,380 lines) are described in Part A, not copied; read them in the source folder when exact code is needed.

---

# PART A - SYNOPSIS

## 1. What it is

| Item | Value |
|---|---|
| Product | Windows desktop app. One portable `.exe`, no installer, no administrator rights |
| File name | `Document Control Editor - V#.#.exe` (about 54 MB; the PDF engine is inside it) |
| Job | Non-technical staff edit Doosan Bobcat North America process documents in a form and get a standard, branded PDF |
| Input | One `.tex` file, or `<name>_source.zip` (the `.tex` plus its pictures) |
| Output | `<name>.pdf` and `<name>_source.zip` |
| Storage | The app stores no documents. They live in SharePoint; the user downloads and uploads by hand |
| Network | None at run time (local only since V3.3). One exception: the PDF engine downloads LaTeX packages once per PC |
| AI at run time | None (manager's requirement). AI is used only to build the tool |
| Owner / sponsor | Gust Faragallah / Gary Ripplinger |

Governing requirements (project charter; they override everything else):
1. No cost to implement or to create documents.
2. All final versions are PDF.
3. Updating documents is time-effective.
4. Repeatable and scalable; a colleague can follow the process unaided.
5. Shareable with any function that asks.
6. Non-AI at run time. Keep it simple.

## 2. Technology

| Layer | Technology | Files |
|---|---|---|
| Screens | Plain HTML, CSS, JavaScript (ES5 style). No framework, no bundler, no npm packages, no CDN | `ui/index.html`, `ui/app.css`, `ui/app.js` |
| Core engine | Plain JavaScript, pure functions, no page access. Runs in the app and in Node (tests) | `ui/core.js`, `ui/fontwidths.js` |
| Bridge | Thin wrapper over Tauri `invoke`; browser fallback for layout checks | `ui/host.js` |
| Desktop shell | Rust, Tauri 2, WebView2 (built into Windows 10/11) | `src-tauri/src/main.rs`, `build.rs`, `Cargo.toml`, `tauri.conf.json`, `capabilities/main.json` |
| PDF engine | Tectonic 0.15.0 (XeTeX), embedded with `include_bytes!`, unpacked on first start | `src-tauri/resources/tectonic.exe` |
| Document design | LaTeX class + TikZ diagram + one template | `ui/templates/doosanqms.cls`, `turtle.tex`, `process-standard.tex` |
| Data rules | JSON Schema (schema version 2), starter document, example text | `ui/templates/process-standard.schema.json`, `new-document.json`, `examples.json` |
| Fonts | Calibri if installed, else bundled Carlito (same character widths, SIL OFL) | `src-tauri/resources/brand/fonts/Carlito-*.ttf` |
| Build | PowerShell 5.1 + batch launcher + Cargo; MSVC C++ Build Tools on the build PC only | `build.ps1`, `BUILD DOCUMENT CONTROL EDITOR.bat` |
| Tests | Node.js, no packages | `tests/run-tests.js`, `tests/test.ps1` |

Rust dependencies: `tauri 2`, `tauri-plugin-dialog 2`, `serde 1` (derive), `serde_json 1`, `base64 0.22`, `zip 2` (deflate only). Release profile: `opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`. Feature `custom-protocol` is switched on by the build so the bundled pages are served.

## 3. Folder layout

```
Document Control Editor/                      (project root, in OneDrive)
  START HERE - User Guide.md                  owner's guide: change cycle, tests, build, rollback
  CHECKLIST - Test the new app.md             5-minute manual check after each build
  RUN TESTS.bat / ACCEPT TEST CHANGES.bat / BUILD DOCUMENT CONTROL EDITOR.bat
  Drop test documents here (.tex or .zip)/    test inputs (QMS-001 ... QMS-030)
  Drop problem files here (documents, screenshots)/
  Test results/Known-good baseline (do not edit)/   <file>.out.tex + <file>.checks.txt
  Test results/Latest run/                    test-results.log, Differences/<file>.txt
  Releases/                                   every built .exe
  Snapshots/                                  one source zip per build
  Prompts/                                    session-start prompt, quick prompts
  Project Docs/                               AI PROJECT CONTEXT, CHANGELOG, DECISIONS, ROADMAP, ARCHITECTURE, app user guide, History/
  qms-editor/                                 THE SOURCE
    README.md  build.ps1  build.log  BUILD DOCUMENT CONTROL EDITOR.bat
    ui/
      index.html  app.css  app.js  core.js  fontwidths.js  host.js
      brand/doosan-bobcat-logo.png            1818 x 276 px
      templates/doosanqms.cls  turtle.tex  process-standard.tex
                process-standard.schema.json  new-document.json  examples.json
    src-tauri/
      Cargo.toml  Cargo.lock  build.rs  tauri.conf.json
      src/main.rs
      capabilities/main.json
      permissions/autogenerated/*.toml        generated, never hand-edited
      gen/                                    generated
      resources/tectonic.exe  capture-word.ps1  brand/fonts/Carlito-*.ttf
      icons/icon.ico (16-256)  icon.png (512)
      Retired/sharepoint.json                 retired files go to a Retired folder, never deleted
    tests/run-tests.js  test.ps1  (+ older dev tests kept for reference)
```

Data on the user's PC (not documents):

| Folder | Contents |
|---|---|
| `%LOCALAPPDATA%\Document-Control-Editor\settings.json` | `name`, `title`, `lastFolder`, `setupDone`, `engineTested` |
| `%LOCALAPPDATA%\Document-Control-Editor\engine\tectonic.exe` | Unpacked PDF engine |
| `%LOCALAPPDATA%\Document-Control-Editor\jobs\w<process id>\<job>\` | Private work folder per running app; `window.lock` held open |
| `%LOCALAPPDATA%\Document-Control-Editor-TeX\` | LaTeX package cache (about 100-150 MB, downloaded once) |
| `%LOCALAPPDATA%\QMS-Editor-build\target` | Rust build output on the build PC (kept outside OneDrive) |

## 4. Architecture and data flow

```
.tex or _source.zip (from the PC)
   -> Home: Upload Current Document / Create a new document
   -> Input list (documents held in memory for this session)  -> Edit
   -> Editor: side menu | form | PDF preview
        live checks every 400 ms after typing (errors red, warnings amber)
        Build preview: core.js writes .tex -> shell runs Tectonic -> PDF shown in an iframe
   -> Finish & create files: adds a Revision History row, builds the PDF, makes the source zip
   -> Output list -> Save to this PC (folder picker)
   -> user uploads BOTH files to SharePoint by hand
```

Rules of the architecture:
- All document logic is in `core.js` (pure, testable in Node). `app.js` only draws screens and calls `core.js` and `host.js`. `main.rs` only does what needs the PC (engine, zip, files).
- Files cross the bridge as base64 strings: `{ name, data }`.
- State is one in-memory object. Nothing about documents is persisted by the app. Closing with unfinished or unsaved work asks first.
- Every command in `main.rs` must also be listed in `build.rs` and allowed in `capabilities/main.json` (`allow-<name-with-hyphens>`).

### 4.1 App state (`S` in app.js)

```
S = { info, settings, inputs: [entry], outputs: [out], seq,
      entry, doc, pageOf, current: 'header', busy, finishing, examples,
      check: { errors, warnings }, checkTimer, pdfUrl, tpl, newDoc }
entry = { key: 'd<n>', base, fileName, source: 'This PC' | 'New', doc, images: { 'maps/x.png': base64 },
          notes, legacy, finished: JSON string of the doc when opened or last finished,
          previewPdf, pageOf, previewNote, loadNotes, notesShown }
out   = { inputKey, base, pdfName, zipName, pdf, zip, pdfSize, zipSize, pictures, created, summary, tex,
          savedTo, savedPaths }
```
"Changed" (dirty) = `JSON.stringify(entry.doc) !== entry.finished`. A new document has `finished = ''`, so it counts as changed until finished.

### 4.2 Shell commands (`main.rs`)

| Command | Arguments | Returns | Notes |
|---|---|---|---|
| `app_info` | - | `{ version, user, engine_ready, settings, data_dir, other_windows }` | Version shown as people read it: `3.5.0` -> `3.5`, `3.4.6` -> `3.46` |
| `save_settings` | `settings` (JSON) | - | Pretty JSON, atomic write |
| `install_engine` | - | `{ engine, cache }` | Writes the embedded engine if missing or a different size |
| `build_pdf` | `job, tex, images[], progress?` | `{ ok, pdf (base64), log, output, seconds, stopped }` | Async, off the UI thread. Emits `engine-log` lines to the window when `progress` |
| `stop_build` | - | - | Sets a flag; the build loop sees it within 100 ms and kills the engine |
| `make_source_zip` | `base, tex, images[]` | base64 zip | Contains `<base>.tex`, pictures, `doosanqms.cls`, `turtle.tex`, `brand/doosan-bobcat-logo.png` |
| `read_zip` | `data` (base64) | `[{ name, data }]` | Keeps `.tex` (not `turtle.tex`) and `maps/*.png/.jpg/.jpeg/.pdf`; skips files over 40 MB |
| `files_exist` | `folder, names[]` | names that exist | Used for "Replace existing files?" |
| `save_files` | `folder, files[]` | written paths | Atomic; plain message when the file is open elsewhere |
| `show_in_folder` | `path` | - | `explorer /select,<path>` |

Shell safety patterns worth copying:
- **Atomic write:** write `<file>.saving`, then rename over the target; never delete the old file first.
- **Safe names:** only `[A-Za-z0-9._-/ ()]`, no `..`, no `:`, no leading `/`.
- **One work folder per running app** with an exclusively opened `window.lock`; on start, folders whose lock can be opened are cleared, locked ones are counted as "other windows".
- **Build limits:** 15-minute timeout; engine started with `CREATE_NO_WINDOW`; stdout and stderr read on threads.
- Closing the main window ends the app.

## 5. Look and feel

Principle (first line of `app.css`): light surfaces, charcoal text, Doosan Endeavour Blue only for primary actions, status and section bars. Full CSS is in Part B1.

### 5.1 Design tokens

| Token | Value | Use |
|---|---|---|
| `--accent` | `#005EB8` | Doosan Endeavour Blue: primary buttons, block bars, links, active states |
| `--ink` | `#211D1E` | Text (Bobcat black) |
| `--muted` | `#BBBCC1` | Logo grey: rules, inactive stepper rings |
| `--bg` | `#F4F5F7` | Window background |
| `--card` | `#FFFFFF` | Cards, top bar, side menu |
| `--line` | `#DADCE0` | Borders |
| `--soft` | `#6B6E75` | Secondary text, labels |
| `--tint` | `#E8EDF6` | Pale blue: active item, column strips, focus ring |
| `--green` / `--green-bg` | `#1E7B34` / `#E3F3E7` | OK |
| `--amber` / `--amber-bg` / `--amber-line` | `#8A5A00` / `#FFF1D6` / `#E7A93B` | Warning |
| `--red` / `--red-bg` | `#A61B1B` / `#FBE3E3` | Error, destructive |
| `--grey` / `--grey-bg` | `#4C4F55` / `#ECEDEF` | Neutral chip |
| `--outline-w` | `190px` | Side menu width |

Typography: `14px/1.45 "Segoe UI", system-ui, -apple-system, Arial, sans-serif`. Top-bar title 16px/600. Field labels 12px/600 in `--soft`. Notes 13px. Chips 12px/600.

Shapes: buttons radius 6px; cards 10-14px; dialogs 12px with shadow `0 10px 40px rgba(0,0,0,.25)` and backdrop `rgba(20,22,26,.4)`; chips radius 10px. Focus: border `--accent` plus `0 0 0 2px var(--tint)`.

Window: 1440 x 920, minimum 1024 x 640, centred, title "Document Control Editor - Doosan Bobcat". The window itself never scrolls; `body` is a flex column (`overflow: hidden`), the top bar is fixed at 56px and the area below scrolls on its own.

### 5.2 Components

| Component | Spec |
|---|---|
| Top bar | 56px, white, bottom border. Logo 28px high, small grey `V#.#` (12px), title, spacer, actions on the right |
| Button `.btn` | White, 1px border, padding 7x14; hover border turns blue; disabled 50% |
| `.btn.primary` | Blue fill, white bold text; hover brightness 1.1 |
| `.btn.primary.delete` | Red fill ("Delete section") |
| `.btn.primary.force` | Dark amber `#B26B00` ("Finish anyway") |
| `.btn.link` | No border, blue text |
| `.btn.icon` | Small square for `↑ ↓ ✕`; `.danger` turns red on hover |
| `.btn.huge` | 17px, padding 14x26, max width 380px (Home buttons) |
| Spinner | 13px ring inside the button; button text becomes "Building…" |
| Chip | Pill; grey / green / amber / red |
| Banner | Rounded box; kinds `error`, `ok`, `info`, `warn`; optional "Show details" toggling a `<pre>` |
| Block (form section) | White card, radius 10px; blue bar with white bold title, lighter "kind" text, tools on the right; body padding 14px |
| Field | Label above, input, grey help below, hint slot for check messages |
| Row card | Bordered card with "Row n" head and `↑ ↓ ✕`; cells in a grid (2 columns when the table has more than 3) |
| Toggle | Two-part segmented control (Placeholder / Image), active part blue |
| Dialog | Native `<dialog>`, 460px wide (980px for `wide`), actions right-aligned, safe button first |
| Progress bar | 6px indeterminate sliding bar |
| Side-menu dot | 8px circle; amber = warnings, red = errors |

Brand asset: `doosan-bobcat-logo.png` = blue italic DOOSAN wordmark, thin grey vertical rule, black Bobcat head and wordmark, on white. Icon: the Bobcat head over the top-left corner of a document icon.

Writing style for every on-screen text: short, plain English, says what to do next, no technical words. Dates print as `22 May 2024`.

## 6. Screens

One page (`index.html`): `<header id="topbar">`, `<main id="main">`, one `<dialog id="dialog">`. Scripts load in the order `fontwidths.js`, `core.js`, `host.js`, `app.js`. All DOM is built with one helper `h(tag, props, ...children)` (`class`, `text`, `value`, `on<event>`, other keys = attributes). Screens are functions that clear and redraw `topbar` and `main`.

### 6.1 Start
Loads `Host.info()` and the four template files in parallel. Then: "already open" warning if other windows exist -> setup wizard if `settings.setupDone` is not set -> Home. If the engine is not in place after an app update it is installed quietly.

### 6.2 Setup wizard (first start; 4 steps)
Stepper across the top (numbered circles; done = green tick, current = blue). One white card, max 720px, heading in blue.

| Step | Content |
|---|---|
| 1 Welcome | What the app does and the two files it returns. "This setup takes about 2-5 minutes and only happens once on this PC. It needs no administrator rights." Button **Start setup →** |
| 2 Your name | Full name and job title (both required; remembered on the PC; nothing is looked up). **Next →**; Enter works |
| 3 PDF engine | Installs the engine, builds one test document, shows a status banner, sliding progress bar and the last 12 log lines in a dark box. Counts package downloads. On failure: plain-English reason, **Try again**, **Skip for now** |
| 4 Done | Names the two Home buttons. **Start using the Document Control Editor** sets `setupDone` |

### 6.3 Home
Top bar: logo, version, "Document Control Editor", spacer, link "Revised by: <name>, <title>" (opens Settings), **⚙ Settings**.

Body (max width 1240px, centred):
1. Two big cards side by side (1.25 : 1). Left, dashed blue border, drag-and-drop target: round icon `⬆`, primary button **Upload Current Document (.zip or .tex)**, help line. Right: round icon `+`, outlined button **Create a new document**, help line.
2. A four-step flow line with numbered blue dots: Upload or create · Edit and preview · Finish · Save and upload to SharePoint.
3. Two panels with an arrow between them: **Input** ("documents loaded in this session - click Edit to open one") and **Output** ("ready to save").

Input item: grey `TEX` tile, file name, `doc_id · title`, status chip (grey "Opened", amber "Changed – not finished", green "Finished – output ready"), source, picture count, "n pictures missing" in amber, buttons **Edit** (primary) and `✕`. Newly added items flash pale blue twice and a green banner at the top disappears after 12 seconds. Uploading never jumps into the editor; the user clicks Edit.

Output card: red `PDF` tile and amber `ZIP` tile with names and sizes, "Finished <date time> · "<summary>"", green "✓ Saved to <folder> Show", the fixed reminder "Next: upload **both** files to the document's SharePoint folder – the PDF and the _source.zip – so the next person edits this version.", buttons **⬇ Save to this PC…** (primary) and **Preview PDF**. With more than one output: **Save all to this PC…**.

Dialogs from Home: **Create a new document** (ID `XXX-###`, title, owner); **Settings** (name, job title, version line, **Run setup again**, Cancel, Save).

### 6.4 Editor
Top bar: **← Home**, logo, version, document title + blue `●` when changed + grey file name, spacer, status chip (green "✓ No warnings", amber "⚠ n warnings", red "✖ n errors"; click jumps to the first problem), **Build preview** (also Ctrl+S), **Finish & create files** (primary; greyed while errors exist).

Three columns:
- **Side menu** (190px, white): Header, Purpose, Turtle diagram, each section, each appendix, Revision History. Active item has a blue left edge and tint; removed items are grey italic; dots show warnings and errors. Click glides to the block. The active item follows scrolling (IntersectionObserver).
- **Form** (flexible, scrolls): a stack of blocks in PDF order. Text boxes grow with their text. Empty fields show grey example text taken from `examples.json`.
- **PDF preview** (45%, grey): empty state "No PDF preview yet…"; after a build an iframe at `#page=<n>&zoom=page-width` showing the page of the part being edited, under a grey bar "Preview - page n (the part you are editing) · Built in 5 s, 3 pages · Nothing is saved yet". Below 1200px width the preview hides behind a **Preview** toggle and slides over from the right.

Blocks:

| Block | Fields |
|---|---|
| Header | Title, Owner, Location, Dept (optional), ISO section(s) (optional, comma separated), Rev date (read-only, set on Finish), Standard banner, Footer classification (drop-down of three approved values) |
| Purpose | One text area |
| Turtle diagram | A 3 x 3 grid that mirrors the printed diagram: Tools and Equipment / (empty) / People; Inputs / Process centre (ellipse) / Outputs; Methods / Risks - Mitigation / Key Measurables. One line = one bullet. Under each box a live hint "n lines · 8 fit comfortably · line 3 longer than 60 characters". **Remove diagram** / **Add a turtle diagram** |
| Section: table | Heading; column-heading strip; rows as cards with `↑ ↓ ✕`; **+ Add row**; checkbox "Print this table on its own landscape page" |
| Section: process | Entries (Site or plant, Process map = appendix drop-down, Summary) with `↑ ↓ ✕`; **+ Add entry** |
| Section: list / text | One text area (one line per item, or blank line between paragraphs) |
| Section: figure | Placeholder / Image toggle, title, picture chooser or owner notice |
| Appendix | Placeholder / Image toggle, title, thumbnail, **Choose picture…** (PNG, JPG, PDF, SVG; SVG is converted to PNG; 25 MB limit; type checked by file signature), extra pictures with captions, **Remove** |
| Revision History | Checkbox "Print only the current revision"; read-only table with `✕` per row; rows not printed are grey |

Every section has **Remove section**. Removing asks only when content would be lost ("Remove Risks? All content in this section will be permanently deleted. This cannot be undone." - red **Delete section** / **Cancel**). A removed section stays as a small card "Risks – not used in this document" with **Add Risks back**. Sections cannot be reordered or newly invented.

Behaviour rules that make it feel stable:
- After any button the form is rebuilt, but the block that was clicked stays exactly where it was on screen.
- **+ Add row** puts the cursor in the first box of the new row and scrolls only if needed.
- A successful preview writes its result next to the PDF, not as a banner; a failed one shows a red banner at the top with "Show details".
- Build failures are translated to plain English by an ordered list of patterns (`QMS.EXPLAIN`): engine blocked, PDF open elsewhere, package download failed, unreadable picture, missing file, missing font, too large, template problem.
- A build running longer than 20 seconds shows a small grey **Stop** link; stopping takes two clicks ("Stop the build? **Keep building** · Stop") and the second only counts after 500 ms. A stopped build is not an error.
- Ctrl+S is ignored while a dialog is open; Esc is ignored while Finish is building.

### 6.5 Finish dialog (wide, two columns)
Left: "Changed since you opened it" - one line per change in plain words (`Risks – row 2, Mitigation`, old value struck through in red → new value in green). Right: Summary of changes (one line, required), Revised by, Job title, Rev. Date (date picker, today). If there are warnings: an amber box listing them and a required checkbox "I have reviewed these warnings - finish anyway"; the button becomes dark amber **Finish anyway**. Errors block Finish entirely.

On Finish: clone the document, append `{ date, by, title, summary }` to `revision_history`, set `meta.rev_date`, write the `.tex`, build the PDF, make the zip, replace any earlier output for that document, then show **Your files are ready** with the output card, **Keep editing** and **Go to Home**.

### 6.6 Other dialogs
- `message(title, text, kind)` - one OK button.
- `ask(title, text, yes, no, red)` - Cancel on the left, action on the right; red variant for deletion.
- **Already open** - "Document Control Editor is open in n other window(s)… do not open the same document in both: the one you finish last replaces the other." Safe button **Close this window** is on the left and is what Enter and Esc choose.
- Replace prompts: existing files in the save folder; a loaded document with unfinished changes ("Replace" / "Keep my changes").
- Closing the window with unfinished or unsaved work: a confirm naming the documents.

## 7. Core engine (`core.js`)

Exposed as `QMSCore` (browser) or `module.exports` (Node).

| Function | Job |
|---|---|
| `renderTex(doc, template, { hasImage, date })` | Document data -> complete `.tex` with the data block appended |
| `fill(template, view)` | Tiny template engine: `@@name@@`, `@@FOR x IN list@@ … @@END@@`, `@@IF x@@ … @@ELSE@@ … @@END@@`, `IF NOT`. A line holding only a marker disappears. Truthiness follows Python rules |
| `texToDoc(text)` | Reads the data block exactly; if there is none, rebuilds the data from the TeX of the former editor (`legacyTexToDoc`); then `migrate` |
| `validate(doc, { hasImage })` | `{ errors, warnings }`, each `{ level, path, where, message, text }` in plain English. Schema check plus semantic checks |
| `diff(old, new)` | List of `[path, old, new]`; items with ids are matched by id, table rows by position |
| `migrate(doc)` | Upgrades older data and fills defaults for newer fields |
| `imagePaths(doc)` | Every `maps/...` file the document refers to |
| `removedSection / restoredSection / sectionHasContent / turtleHasContent / isRemoved` | Remove and add-back logic |
| `findAutoLinks(text)` | Plain `https://`, `www.` and e-mail addresses become links when the `.tex` is written; stored text is unchanged |
| `textWidth(text, size, bold)` | Width from the Carlito width table in `fontwidths.js` |

Constants: `SCHEMA_VERSION = 2`; `COLORS = { accent: '005EB8', ink: '211D1E', muted: 'BBBCC1' }`; `LIMITS = { turtle_box_lines: 8, turtle_line_chars: 60, table_cell_chars: 400 }`; `REVISION_ROWS_PRINTED = 7`; `FOOTER_CLASSIFICATIONS` = `CONFIDENTIAL | AUTHORIZED USE ONLY` (default), `INTERNAL USE | OFFICE AND STUDENT EMPLOYEES`, `PUBLIC | APPROVED FOR PUBLIC DISTRIBUTION`; `REVISION_HEADING = 'Revision History – (required Annually as a minimum)'`.

Text to LaTeX: control and private-use characters are dropped; `\ { } & % $ # _ ~ ^` are escaped; `/` may break in table cells; line breaks become `\newline{}`, blank lines `\par`. Links are written `[text](https://address)` and stored as numbered `\qmsurl…` macros.

Table sizing (automatic, no user input): for each table try font sizes 9.5, 9.0, 8.5, 8.0, 7.5, 7.0 pt. For each size compute per column the minimum width (longest word) and desired width (longest line) from real character widths, plus 14 pt cell padding. Skip sizes whose minimums exceed the page (7.3 in portrait, 595 pt landscape). Share spare width in proportion to each column's text area. Pick the largest size whose estimated height is within 15% of the shortest. Output column fractions as `L{\qmscol{0.1234}}`.

Checks:
- Errors (block Finish): schema violations, duplicate section ids or appendix letters, a process entry pointing to a missing appendix, table rows with the wrong number of cells, impossible dates.
- Warnings (need a tick to finish): empty Title, Owner, Location, banner, Purpose, turtle centre or risks; turtle box over 8 lines or a line over 60 characters; table cell over 400 characters; picture not added, wrong type or wrong folder; broken or text-less links; a heading-less part under a removed section; leftover "unsorted" text.

## 8. Document data format

A document is one JSON object. Field ids are permanent; never rename one.

```
{
  "schema_version": 2,
  "doc_id": "QMS-022",                       // XXX-### (3 letters, dash, 3 digits)
  "template": "process-standard",
  "meta": { "title", "owner", "location", "dept": null, "section": ["8.5"], "rev_date": "2024-05-22",
            "standard_banner", "footer_classification" },
  "purpose": "…",
  "turtle": null | { "center", "tools_equipment": [], "inputs": [], "methods": [], "risks_ref": null,
                     "risks": [], "people": [], "outputs": [], "key_measurables": [] },
  "sections": [
    { "id", "type": "table" | "competency" | "records" | "definitions", "heading", "columns": [] | null,
      "rows": [[…]], "orientation"?: "landscape", "removed"?: true },
    { "id", "type": "process", "heading", "sites": [ { "site", "summary", "appendix": "A" } ] },
    { "id", "type": "references" | "bullets", "heading", "items": [] },
    { "id", "type": "free_text", "heading", "paragraphs": [] },
    { "id", "type": "figure", "heading", "state": "placeholder" | "image", "title", "owner_note", "image", "images": [] }
  ],
  "appendices": [ { "id": "A", "title", "kind": "process_map" | "figure", "state": "placeholder" | "image",
                    "owner_note", "image": "maps/QMS-022_A.png", "images": [ { "file", "caption" } ], "source" } ],
  "revision_history": [ { "rev"?, "date", "by", "title", "summary" } ],
  "revision_print_current_only": false,
  "unsorted"?: []
}
```

The `.tex` file as stored:
```
% Written by the Document Control Editor on 2026-11-23 - open this file in the Document Control Editor to change it.
…complete LaTeX document…
\end{document}

% ====== DOCUMENT CONTROL EDITOR DATA … ======
%QMS-DATA-BEGIN v2
%| { …the JSON, pretty-printed, every line prefixed "%| " …
%QMS-DATA-END
```
TeX ignores everything after `\end{document}`, so the file is at once a buildable document and its own database. Reading: a file made by this editor must have a complete data block or it is refused as damaged (never repaired); a file with no marks must contain `\end{document}` and goes to the legacy reader.

`<name>_source.zip` = `<name>.tex`, `maps/*` pictures, `doosanqms.cls`, `turtle.tex`, `brand/doosan-bobcat-logo.png`. It can be rebuilt with any TeX engine without the app. Pictures are stored as `maps/<docid>_<slot>[_n].<ext>`.

## 9. PDF design

Class `doosanqms.cls` (Part B6), template `process-standard.tex` (Part B7).

| Element | Spec |
|---|---|
| Page | US Letter, 0.6 in margins, 11pt article base; head height 68pt, head sep 10pt, foot skip 30pt |
| Colours | accent `005EB8`, ink `211D1E`, muted `BBBCC1`, tint = accent 10%, label = ink 65% |
| Font | Calibri, else bundled Carlito; TeX and font ligatures off; no automatic hyphenation; `parindent 0`, `parskip 4pt` |
| Header (every page) | Three columns at 9pt: logo 1.85 in wide; Title (bold) / Owner / Location (/ Dept); (Section /) Rev Date / Page x of y. Labels bold in label grey. Blue rule 1.5pt underneath |
| Footer (every page) | Grey rule 0.6pt; three centred bold 8pt lines: "Use of a superseded or obsolete document is prohibited. It is the user's responsibility to verify this document is current prior to each use." / "Printed Copies are Uncontrolled" / classification |
| Banner | Tint box; banner text centred, blue, bold 12.5pt; purpose paragraph below |
| Section bar | Full-width blue box, white bold 12pt |
| Sub bar | Blue bold 11pt text with a grey hairline |
| Tables | `longtable`, header row tinted and repeated on each page, grey rules, `arraystretch 1.25`, ragged-right cells, 9.5pt default |
| Turtle diagram | TikZ, page 1. Side boxes 30% of text width, centre circle 24.5%. Blue title bars (white bold 8.5pt), white bodies with grey border, 9pt text. Thick blue arrows Inputs -> Process -> Outputs; thin pale-blue arrows from the corner boxes. Equal row heights. Scales down to 80% to fit, else moves to the next page |
| Revision History | Table of the 7 newest rows (or 1), with an italic note on how many are hidden |
| Appendices | One per page, bar "Appendix A – Title"; picture at full width up to 78% of text height, never redrawn; or a dashed blue rounded placeholder box "Appendix A — To be created" with an owner notice |
| Links | Blue |
| Page report | The template writes `QMSCHECK: INFO - section <id> on page <n>` lines to the log; the app reads them so the preview opens at the page being edited |

Order: banner + purpose -> turtle (own page 1; omitted when null) -> sections in file order -> Revision History -> appendices.

## 10. Build, test and release

**Build** (`BUILD DOCUMENT CONTROL EDITOR.bat` -> `build.ps1`, 7 steps): (1) safety checks: OneDrive conflict copies, the two version numbers match, each part 0-9, ask before rebuilding a released version; (2) run the tests, stop unless PASS; (3) Rust (per-user install if missing); (4) check MSVC C++ Build Tools; (5) fetch `tectonic.exe` if missing, print its SHA256; (6) `cargo build --release --features custom-protocol` with `CARGO_TARGET_DIR` outside OneDrive, company proxy passed on; (7) copy `qms-editor.exe` to `Releases\Document Control Editor - V#.#.exe` and write `Snapshots\Document Control Editor V#.# - Source.zip` (source + test baseline + Project Docs; never overwritten). Everything is logged to `build.log`. The window ends with `DONE:` or `STOPPED: <reason>`.

**Tests** (`RUN TESTS.bat` -> `test.ps1` -> `run-tests.js`): for every test document and the two built-in samples: read as the app does, run the checks, write the `.tex` (fixed date `2000-01-01`), read it back and confirm nothing was lost, compare with the known-good baseline. Results: NEW, SAME, CHANGED, FAIL. Exit codes 0 PASS, 1 CHANGED, 2 FAIL, 3 Node missing. `ACCEPT TEST CHANGES.bat` makes the current results the baseline; only the owner runs it, after comparing with the AI's predicted list. PDF building is not automated; the manual checklist covers it.

**Manual checklist** (about 5 minutes, after every build): version shown, upload, edit, changed marker, preview, page 1 look, warnings dots, Finish, save, reopen the saved zip, plus checks specific to the change.

**Version rule:** every software change gets a new number before it is built. Bug fix = next hundredth (V3.1 -> V3.11; files `3.1.0` -> `3.1.1`). Feature = next tenth (V3.1 -> V3.2; files `3.2.0`). Each part is 0-9. Both `Cargo.toml` and `tauri.conf.json` must match. Tooling or documentation only = no new number.

**No Git.** Safety comes from small versions, a snapshot zip per build, OneDrive version history and tests inside the build.

## 11. Working method (how the project is run with an AI)

- A standing brief (`AI PROJECT CONTEXT.md`) is read first in every session, then CHANGELOG, DECISIONS, ROADMAP, the user guide, the README and the latest test and build logs. The session opens with a status of at most six lines.
- **Grill first:** one question at a time, each with a recommended answer and reason, until nothing important is open. Facts are looked up, not asked.
- Then a plan: new version number, files to change, which test documents will show CHANGED and why, the manual checks. No file is edited until the owner replies **go**.
- A version holds as many related changes as can be planned, built and checked reliably in one session; larger requests are split.
- The AI runs the Node tests on its side, never writes the baseline, cannot compile Rust; the owner's build is the first compile, so shell changes are kept small and reviewed line by line.
- Nothing is deleted; retired files move to a `Retired/` folder.
- Hand-over message: version, what changed, test result, expected CHANGED list, one minimal numbered step list for the owner.
- Docs updated in the same change: CHANGELOG (status "Built – awaiting check" -> "Known-good" with date), DECISIONS (choice and why, newest first), ROADMAP (Done, Requested, Backburner, Candidates).

## 12. Decisions worth knowing

| Decision | Why |
|---|---|
| One portable `.exe`, setup wizard, engine embedded | Non-technical users, no installer, no admin rights |
| No documents inside the app | Keeps the app small; SharePoint does document control |
| Local only; SharePoint code removed, not hidden | The integration was unreliable; a local app gives IT nothing to ask about |
| The file carries its own data block; field ids are permanent | Exact reopening; future change tracking |
| Damaged files are refused, never repaired | A repair could lose content silently; SharePoint keeps the good copy |
| Warnings do not block Finish; errors do | Owner's decision |
| Destructive or risky choices: safe button on the left and chosen by Enter and Esc | A key pressed without reading does the harmless thing |
| Pop-ups only when something would be lost | Fewer interruptions |
| Stop link appears after 20 s, two clicks | A normal build looks unchanged; nobody stops a build by accident |
| Version shown as small grey V#.# next to the logo on every screen | Always visible, also in screenshots of problems |
| Most restrictive footer classification by default | Protects the company when nobody chooses |
| Rename only what users see (V3.5); internal names stay `QMS` | Invisible to users, about 800 places, would create a second file format forever |
| Saving replaces in one step, never deletes first | A failed save leaves the previous file intact |
| No new frameworks, packages, services or costs | Charter; keep it simple |

## 13. Version history (short)

| Version | Change |
|---|---|
| v1 (Oct 2026) | HTML page + Python server with a document library |
| V2.0 | Tauri desktop app; `.tex` in, PDF + source zip out; wizard; Input / Output |
| V3.0 | Zip-first opening; SharePoint upload split |
| V3.1 | Remove a Revision History row |
| V3.2 | Optional ISO section; footer classification; print only current revision |
| V3.3 | Local only; version next to the logo |
| V3.4 | Remove and add back sections; automatic links |
| V3.41 | Change list in plain words |
| V3.42 | No scroll jumps |
| V3.43 | Six stability fixes in the screens |
| V3.44 | Cut-off files refused |
| V3.45 | Several windows safe; atomic save; zip work off the UI thread |
| V3.46 | Stop a long build |
| V3.5 | Renamed Document Control Editor; new icon |

Backburner: appendix readability. Long term: change tracking per field (Phase 2).

## 14. What carries over to the Executive MBO Management System

Reusable as is: the Tauri 2 shell pattern (portable `.exe`, no installer), the design tokens and components in section 5, the single-page screen pattern with one `h()` helper, the split "pure core engine / screens / thin bridge / small shell", plain-English checks with errors blocking and warnings acknowledged, the diff shown as "old → new" in plain words, atomic save, safe-button-left dialogs, the version tag by the logo, the build script with tests inside it, the snapshot per build, and the working method in section 11.

Different in the MBO system: it keeps its own data in a shared folder (this app keeps none), needs "in use by…" handling for three admins, needs named versions and a change log, exports Excel rather than PDF, and so needs no PDF engine, LaTeX templates or first-run package download.

---

# PART B - SOURCE FILES (word for word, V3.5)

## B1. `ui/app.css`

````css
/* Document Control Editor styles (v2.0): light surfaces, charcoal text, Doosan Endeavour Blue only for
   primary actions, status and section bars. */
:root {
  --accent: #005EB8;
  --ink: #211D1E;
  --muted: #BBBCC1;
  --bg: #F4F5F7;
  --card: #FFFFFF;
  --line: #DADCE0;
  --soft: #6B6E75;
  --tint: #E8EDF6;
  --green: #1E7B34;   --green-bg: #E3F3E7;
  --amber: #8A5A00;   --amber-bg: #FFF1D6;  --amber-line: #E7A93B;
  --red: #A61B1B;     --red-bg: #FBE3E3;
  --grey: #4C4F55;    --grey-bg: #ECEDEF;
  --outline-w: 190px;
}
* { box-sizing: border-box; }
html, body { height: 100%; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font: 14px/1.45 "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
  display: flex; flex-direction: column; overflow: hidden;
}
button, input, textarea, select { font: inherit; color: inherit; }
.loading { padding: 40px; color: var(--soft); }

/* ---------- top bar ---------- */
.topbar {
  display: flex; align-items: center; gap: 14px; flex: none;
  height: 56px; padding: 0 18px; background: var(--card); border-bottom: 1px solid var(--line);
}
.topbar img.logo { height: 28px; }
.topbar .title { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.topbar .title .id { color: var(--soft); font-weight: 400; margin-left: 8px; }
.topbar .title .dot { color: var(--accent); margin-left: 6px; }
.topbar .spacer { flex: 1; }
.topbar .user { color: var(--soft); font-size: 13px; }
.topbar .version { color: var(--soft); font-size: 12px; margin-left: -6px; white-space: nowrap; }
.back { color: var(--accent); text-decoration: none; font-weight: 600; white-space: nowrap; }
.topbar .back.btn { padding: 4px 6px; }
.back:hover { text-decoration: underline; }

.btn {
  border: 1px solid var(--line); background: var(--card); border-radius: 6px;
  padding: 7px 14px; cursor: pointer; white-space: nowrap;
}
.btn:hover:not(:disabled) { border-color: var(--accent); }
.btn:disabled { opacity: .5; cursor: not-allowed; }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.btn.primary:hover:not(:disabled) { filter: brightness(1.1); }
.btn.primary.delete { background: var(--red); border-color: var(--red); }   /* V3.4: "Delete section" */
.btn.small { padding: 3px 9px; font-size: 13px; }
.btn.icon { padding: 2px 8px; min-width: 30px; }
.btn.link { border: none; background: none; color: var(--accent); padding: 2px 4px; }
.btn.danger:hover:not(:disabled) { border-color: var(--red); color: var(--red); }
.spinner {
  display: inline-block; width: 13px; height: 13px; margin-right: 7px; vertical-align: -2px;
  border: 2px solid rgba(255,255,255,.45); border-top-color: #fff; border-radius: 50%;
  animation: spin .8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* ---------- document view: outline | form | preview ---------- */
.docview { flex: 1; display: flex; min-height: 0; }
.outline {
  width: var(--outline-w); flex: none; overflow: auto; padding: 14px 8px 30px;
  border-right: 1px solid var(--line); background: var(--card);
}
.outline a {
  display: block; padding: 5px 10px; border-radius: 5px; color: var(--ink); text-decoration: none;
  font-size: 13px; line-height: 1.3; border-left: 3px solid transparent; margin-bottom: 1px;
}
.outline a:hover { background: var(--bg); }
.outline a.active { background: var(--tint); border-left-color: var(--accent); font-weight: 600; }
.outline a.sub { padding-left: 20px; color: var(--soft); }
.outline a.removed { color: var(--soft); opacity: .55; font-style: italic; }   /* V3.4: not used in this document */
.outline .dot-warn { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--amber-line); margin-left: 6px; }
.formpane { flex: 1; min-width: 0; overflow: auto; padding: 16px 22px 120px; }   /* V3.42: no glide on every scroll - side menu and warning jumps glide on their own */
.preview { width: 45%; flex: none; border-left: 1px solid var(--line); background: #E9EAED; display: flex; flex-direction: column; }
.preview iframe { flex: 1; width: 100%; border: 0; background: #E9EAED; }
.preview .pv-empty { margin: auto; padding: 30px; text-align: center; color: var(--soft); max-width: 340px; }
.preview .pv-bar { flex: none; padding: 6px 12px; font-size: 12px; color: var(--soft); background: var(--card); border-bottom: 1px solid var(--line); }
.pv-toggle { display: none; }
@media (max-width: 1199px) {
  .preview { display: none; }
  body.show-preview .preview { display: flex; position: fixed; top: 56px; right: 0; bottom: 0; width: min(720px, 92vw); z-index: 20; box-shadow: -4px 0 18px rgba(0,0,0,.18); }
  .pv-toggle { display: inline-block; }
}

/* ---------- banner ---------- */
.banner { border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; border: 1px solid; }
.banner.error { background: var(--red-bg); border-color: #E7B4B4; color: var(--red); }
.banner.ok { background: var(--green-bg); border-color: #B5DCBF; color: var(--green); }
.banner .msg { white-space: pre-wrap; }
.banner pre { white-space: pre-wrap; font-size: 12px; color: var(--ink); background: rgba(255,255,255,.7); padding: 8px; border-radius: 6px; max-height: 260px; overflow: auto; }

/* ---------- form blocks ---------- */
.block { background: var(--card); border: 1px solid var(--line); border-radius: 10px; margin-bottom: 18px; scroll-margin-top: 12px; }
.block > .bar {
  display: flex; align-items: center; gap: 10px; padding: 8px 14px;
  background: var(--accent); color: #fff; border-radius: 9px 9px 0 0; font-weight: 600;
}
.block > .bar .kind { font-weight: 400; opacity: .85; font-size: 12px; }
.block > .bar .spacer { flex: 1; }
.block > .bar .btn { background: rgba(255,255,255,.14); border-color: rgba(255,255,255,.35); color: #fff; }
.block > .body { padding: 14px; }
.note { color: var(--soft); font-size: 13px; margin: 0 0 10px; }
.field { display: block; margin-bottom: 12px; }
.field > span.lab { display: block; font-size: 12px; font-weight: 600; color: var(--soft); margin-bottom: 3px; }
.field > span.help { display: block; font-size: 12px; color: var(--soft); margin-top: 3px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
input[type=text], textarea, select {
  width: 100%; padding: 7px 9px; border: 1px solid var(--line); border-radius: 6px; background: #fff;
}
input[type=text]:focus, textarea:focus, select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 2px var(--tint); }
input::placeholder, textarea::placeholder { color: #A9ACB2; }
input[readonly] { background: var(--bg); color: var(--soft); }
textarea { resize: vertical; min-height: 36px; overflow: hidden; }
.heading-input { font-weight: 600; }
.hint { font-size: 12px; color: var(--soft); margin-top: 3px; }
.hint.warn { color: var(--amber); font-weight: 600; }
.over textarea, textarea.over { border-color: var(--amber-line); }

/* turtle: same arrangement as the diagram */
.turtle { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
.turtle .box { border: 1px solid var(--line); border-radius: 8px; padding: 8px; background: #FBFBFC; }
.turtle .box .lab { display: block; font-size: 11px; font-weight: 700; letter-spacing: .03em; color: var(--accent); margin-bottom: 4px; }
.turtle .centre { display: flex; align-items: center; justify-content: center; }
.turtle .centre .ring { width: 100%; border: 2px solid var(--accent); border-radius: 50%; aspect-ratio: 1.6; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 14px 20px; background: var(--tint); }
.turtle .centre .ring textarea { text-align: center; font-weight: 600; background: #fff; }
.turtle .empty { visibility: hidden; }
.risksref { margin-top: 6px; }

/* table rows as cards */
.colstrip { display: grid; gap: 8px; padding: 8px; background: var(--tint); border-radius: 8px; margin-bottom: 10px; }
.colstrip .lab { font-size: 11px; font-weight: 700; color: var(--accent); }
.rowcard { border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px 4px; margin-bottom: 8px; background: #FCFCFD; }
.rowcard .rowhead { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.rowcard .rowhead .rn { font-size: 12px; font-weight: 700; color: var(--soft); flex: 1; }
.rowcard .cells { display: grid; gap: 4px 12px; }
.rowcard .field { margin-bottom: 6px; }
.addrow { margin-top: 4px; }
.check { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--soft); margin-top: 10px; }

/* appendices / figures */
.toggle { display: inline-flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; margin-bottom: 10px; }
.toggle button { border: none; background: #fff; padding: 6px 14px; cursor: pointer; }
.toggle button.on { background: var(--accent); color: #fff; font-weight: 600; }
.thumb { max-width: 100%; max-height: 220px; border: 1px solid var(--line); border-radius: 6px; display: block; margin: 8px 0; background: #fff; }
.filename { font-size: 13px; color: var(--soft); }
.placeholder-preview { border: 2px dashed var(--accent); border-radius: 8px; padding: 12px; background: var(--tint); }

/* revision history */
table.rev { width: 100%; border-collapse: collapse; font-size: 13px; }
table.rev th { text-align: left; background: var(--tint); padding: 6px 8px; }
table.rev td { border-top: 1px solid var(--line); padding: 6px 8px; vertical-align: top; }
table.rev tr.not-printed td { color: #8A8F98; }
table.rev .rev-del { width: 1%; white-space: nowrap; text-align: right; }
table.rev td.rev-del { padding: 3px 4px; }
.unsorted li { margin-bottom: 6px; }
.unsorted .txt { white-space: pre-wrap; font-size: 13px; }

/* dialog */
dialog { border: none; border-radius: 12px; padding: 0; width: min(460px, 92vw); box-shadow: 0 10px 40px rgba(0,0,0,.25); }
dialog::backdrop { background: rgba(20,22,26,.4); }
dialog .dlg { padding: 20px 22px; }
dialog h2 { margin: 0 0 12px; font-size: 18px; }
dialog .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 8px; }
dialog .err { color: var(--red); font-size: 13px; min-height: 18px; }

/* ---------- validation hints (step 1.6c): amber = warning, red = error ---------- */
.hint-slot:empty { display: none; }
.hint-slot { margin-top: 4px; }
.msg-warn, .msg-err { font-size: 12px; font-weight: 600; margin-top: 2px; }
.msg-warn { color: var(--amber); }
.msg-err { color: var(--red); }
.warnfield { border-color: var(--amber-line) !important; background: #FFFBF2; }
.errfield { border-color: #D66 !important; background: #FFF6F6; }
.block > .body > .hint-slot { background: var(--amber-bg); border-radius: 6px; padding: 6px 10px; margin: 0 0 10px; }
.block > .body > .hint-slot:empty { display: none; }
.formpane > .hint-slot { background: var(--amber-bg); border-radius: 8px; padding: 8px 12px; margin-bottom: 14px; }
.outline .odot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-left: 6px; vertical-align: 1px; }
.outline .odot.warn { background: var(--amber-line); }
.outline .odot.err { background: var(--red); }
.chip.status { border: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; padding: 4px 10px; }
.btn.greyed { opacity: .5; }
.banner.warn { background: var(--amber-bg); border-color: var(--amber-line); color: var(--amber); }

/* ---------- Finish dialog ---------- */
dialog.wide { width: min(980px, 95vw); }
.dlg.wide h3 { font-size: 14px; margin: 0 0 8px; }
.pub-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 22px; }
.pub-left { max-height: 60vh; overflow: auto; border-right: 1px solid var(--line); padding-right: 16px; }
.change { border-bottom: 1px solid var(--line); padding: 7px 0; font-size: 13px; }
.change .cf { font-weight: 600; }
.change .old { color: var(--red); text-decoration: line-through; }
.change .new { color: var(--green); }
.change .arrow { color: var(--soft); }
.change .cw { color: var(--soft); font-size: 12px; }
.pub-warn { background: var(--amber-bg); border-radius: 8px; padding: 8px 12px; margin-bottom: 10px; font-size: 13px; }
.pub-warn ul { margin: 6px 0; padding-left: 18px; }
dialog .err { white-space: pre-wrap; }
input[type=date] { padding: 6px 9px; border: 1px solid var(--line); border-radius: 6px; }
@media (max-width: 800px) { .pub-grid { grid-template-columns: 1fr; } .pub-left { border-right: none; padding-right: 0; } }

/* finishing with warnings: a deliberate, visible choice */
.btn.warned { border-color: var(--amber-line); color: var(--amber); font-weight: 600; background: var(--amber-bg); }
.btn.primary.force { background: #B26B00; border-color: #B26B00; }
.check.strong { color: var(--ink); font-weight: 600; }


/* ======================================================================
   v2.0: Home (two buttons + Input / Output), setup wizard, SharePoint
   ====================================================================== */
.spacer { flex: 1; }
.row { display: flex; gap: 10px; align-items: center; margin: 8px 0; }
.note { color: var(--soft); }
.chip { font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 10px; white-space: nowrap; }
.chip.grey { background: var(--grey-bg); color: var(--grey); }
.chip.green { background: var(--green-bg); color: var(--green); }
.chip.amber { background: var(--amber-bg); color: var(--amber); }
.chip.red { background: var(--red-bg); color: var(--red); }
.banner.info { background: var(--tint); border-color: #BFD3EC; color: #0B3D73; }
.btn.big { padding: 10px 22px; font-size: 15px; }
.btn.huge { padding: 14px 26px; font-size: 17px; border-radius: 8px; width: 100%; max-width: 380px; }
.btn.huge:not(.primary) { border: 2px solid var(--accent); color: var(--accent); font-weight: 600; }
.progress { height: 6px; background: var(--grey-bg); border-radius: 3px; overflow: hidden; margin: 10px 0; }
.progress .ind { height: 100%; width: 35%; background: var(--accent); border-radius: 3px; animation: slide 1.4s ease-in-out infinite; }
@keyframes slide { 0% { margin-left: -35%; } 100% { margin-left: 100%; } }
.msgtext { white-space: pre-wrap; }

.home { flex: 1; overflow: auto; padding: 26px 32px 40px; }
.bigbuttons { display: grid; grid-template-columns: 1.25fr 1fr; gap: 20px; max-width: 1240px; margin: 0 auto; }
.bigcard { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 24px 26px 22px;
  display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
.bigcard.upload { border: 2px dashed #9DBDE3; background: #FAFCFF; }
.bigcard.upload.hover { border-color: var(--accent); background: var(--tint); }
.bigcard p { margin: 0; color: var(--soft); max-width: 460px; }
.bigicon { width: 54px; height: 54px; border-radius: 50%; background: var(--tint); color: var(--accent); font-size: 28px; font-weight: 700;
  display: flex; align-items: center; justify-content: center; }
.or { display: flex; align-items: center; gap: 10px; width: 100%; max-width: 380px; color: var(--soft); font-size: 12px; }
.or::before, .or::after { content: ''; flex: 1; border-top: 1px solid var(--line); }
.flow { display: flex; justify-content: center; gap: 28px; list-style: none; padding: 0; margin: 18px auto; color: var(--soft); font-size: 13px; }
.flow li { display: flex; align-items: center; gap: 8px; }
.flow .n { width: 22px; height: 22px; border-radius: 50%; background: var(--accent); color: #fff; font-weight: 700; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; }
.io { display: grid; grid-template-columns: 1fr 34px 1fr; gap: 10px; max-width: 1240px; margin: 0 auto; align-items: start; }
.io-arrow { align-self: center; text-align: center; font-size: 26px; color: var(--muted); }
.panel { background: var(--card); border: 1px solid var(--line); border-radius: 12px; min-height: 220px; display: flex; flex-direction: column; }
.panel-head { display: flex; align-items: baseline; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
.panel-head h2 { margin: 0; font-size: 16px; color: var(--accent); }
.io-list { padding: 10px; display: flex; flex-direction: column; gap: 10px; }
.io-empty { text-align: center; padding: 30px 10px; color: var(--soft); }
.io-empty p { margin: 4px 0; }
.io-item { display: flex; gap: 12px; align-items: center; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; cursor: pointer; background: #fff; }
.io-item:hover { border-color: var(--accent); }
.io-item.out { flex-direction: column; align-items: stretch; cursor: default; gap: 8px; }
.io-item.out:hover { border-color: var(--line); }
.io-main { flex: 1; min-width: 0; }
.io-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.io-sub { font-size: 12px; color: var(--soft); margin-top: 2px; }
.io-sub .src { font-weight: 600; }
.io-actions { display: flex; gap: 6px; align-items: center; }
.io-actions.wide { flex-wrap: wrap; }
.io-files { display: flex; flex-direction: column; gap: 6px; }
.io-file { display: flex; gap: 10px; align-items: center; }
.io-file .note { margin-left: auto; font-size: 12px; }
.io-icon { flex: none; width: 40px; height: 40px; border-radius: 6px; color: #fff; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; }
.io-icon.small { width: 30px; height: 20px; font-size: 9px; vertical-align: middle; }
.io-file .io-icon { width: 34px; height: 26px; font-size: 10px; }
.io-icon.tex { background: #4C4F55; }
.io-icon.pdf { background: #C4314B; }
.io-icon.zip { background: #8A5A00; }
.okline { font-size: 12px; color: var(--green); font-weight: 600; }
.warntext { color: var(--amber); font-weight: 600; }
@media (max-width: 1000px) { .bigbuttons, .io { grid-template-columns: 1fr; } .io-arrow { transform: rotate(90deg); } }

.wizard { flex: 1; overflow: auto; padding: 26px 20px 40px; }
.stepper { display: flex; justify-content: center; gap: 22px; list-style: none; padding: 0; margin: 0 auto 20px; color: var(--soft); font-size: 13px; }
.stepper li { display: flex; align-items: center; gap: 8px; }
.stepper .n { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--muted); display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; }
.stepper li.on { color: var(--ink); font-weight: 600; }
.stepper li.on .n { border-color: var(--accent); background: var(--accent); color: #fff; }
.stepper li.done .n { border-color: var(--green); background: var(--green); color: #fff; }
.wz-card { max-width: 720px; margin: 0 auto; background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 26px 32px; }
.wz-card h1 { font-size: 22px; margin: 0 0 12px; color: var(--accent); }
.wz-card p { line-height: 1.55; }
.wz-nav { display: flex; justify-content: space-between; align-items: center; margin-top: 22px; }
.wz-status { margin-top: 12px; }
.wz-log { background: #1E1F22; color: #CFD2D6; font-size: 11px; border-radius: 6px; padding: 8px 10px; max-height: 190px; overflow: auto; white-space: pre-wrap; }
.wz-log:empty { display: none; }
.wz-card .err { color: var(--red); font-size: 13px; min-height: 18px; }

.remind { font-size: 13px; margin: 6px 0 2px; }
.search { flex: 1; max-width: 360px; padding: 7px 11px; border: 1px solid var(--line); border-radius: 6px; background: var(--card); }
.pdfdlg .pdfframe { width: 100%; height: 72vh; border: 1px solid var(--line); border-radius: 6px; }
.extra-pic { margin-top: 8px; }
dialog .actions .spacer { flex: 1; }

.row.tight { margin: 0; }
.row.tight input { flex: 1; }

/* v2.0.1: the page area fills the window below the top bar and scrolls on its own, so long
   Input / Output lists are always reachable (the window itself never scrolls). */
#main { flex: 1; min-height: 0; display: flex; flex-direction: column; }
#main.docview { flex-direction: row; }
.home, .wizard { flex: 1; min-height: 0; overflow-y: auto; }
dialog { max-height: 92vh; overflow-y: auto; }
.io-item.new { border-color: var(--accent); box-shadow: 0 0 0 2px var(--tint); animation: qmsflash 1.6s ease-out 2; }
@keyframes qmsflash { 0% { background: var(--tint); } 100% { background: #fff; } }
.piccontrols { margin-top: 8px; }
.piccontrols .help { font-size: 12px; color: var(--soft); margin-top: 4px; }
.thumbpdf { width: 100%; height: 320px; border: 1px solid var(--line); border-radius: 6px; background: #fff; margin: 8px 0; }

/* V3.46: "Stop" for a build that runs long - small and plain on purpose */
.stop-build { font-size: 12px; color: var(--soft); white-space: nowrap; }
.stop-build:empty { display: none; }
.stop-build .btn.link { font-size: 12px; color: var(--soft); text-decoration: underline; }
.stop-build .btn.link.keep { color: var(--accent); font-weight: 600; text-decoration: none; }
.wz-card .stop-build { display: block; margin-top: 8px; }
````

## B2. `ui/index.html`

````html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Document Control Editor</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="app.css">
</head>
<body>
<!-- Document Control Editor (formerly QMS Editor) v2.0 (Tauri desktop app). Vanilla HTML/CSS/JS: no frameworks, no CDN, works offline. -->
<header class="topbar" id="topbar"></header>
<main id="main"><p class="loading">Loading…</p></main>
<dialog id="dialog"></dialog>
<script src="fontwidths.js"></script>
<script src="core.js"></script>
<script src="host.js"></script>
<script src="app.js"></script>
</body>
</html>
````

## B3. `ui/host.js`

````js
/* Document Control Editor - bridge to the desktop app (Tauri).
   Host.*  : files, PDF engine, folders on this PC. The app is local only (V3.3): no SharePoint
             connection; users upload the PDF and the _source.zip to SharePoint by hand.
   Opened in a normal browser (no Tauri) the editor still works for checking the layout of the
   screens; building PDFs needs the desktop app. */
'use strict';

(function (root) {
  var T = root.__TAURI__ || null;
  var Host = { isApp: !!(T && T.core) };

  function invoke(cmd, args) {
    if (!Host.isApp) { return Promise.reject(new Error('This needs the Document Control Editor desktop app.')); }
    return T.core.invoke(cmd, args || {}).catch(function (e) { throw new Error(typeof e === 'string' ? e : (e && e.message) || String(e)); });
  }
  Host.invoke = invoke;

  /* ---------- bytes ---------- */
  Host.bytesToB64 = function (bytes) {
    var bin = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) { bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)); }
    return btoa(bin);
  };
  Host.b64ToBytes = function (b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { out[i] = bin.charCodeAt(i); }
    return out;
  };
  Host.textToB64 = function (text) { return Host.bytesToB64(new TextEncoder().encode(text)); };
  Host.b64ToText = function (b64) {
    var text = new TextDecoder('utf-8').decode(Host.b64ToBytes(b64));
    return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
  };
  Host.readFile = function (file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { reject(new Error(file.name + ' could not be read.')); };
      r.readAsDataURL(file);
    });
  };

  /* ---------- app ---------- */
  Host.info = function () {
    if (!Host.isApp) {
      var s = {};
      try { s = JSON.parse(localStorage.getItem('qms-settings') || '{}'); } catch (e) { s = {}; }
      return Promise.resolve({ version: 'browser', user: '', engine_ready: false, settings: s, browser: true });
    }
    return invoke('app_info');
  };
  Host.saveSettings = function (settings) {
    if (!Host.isApp) { localStorage.setItem('qms-settings', JSON.stringify(settings)); return Promise.resolve(); }
    return invoke('save_settings', { settings: settings });
  };
  Host.installEngine = function () { return invoke('install_engine'); };
  Host.onEngineLog = function (cb) {
    if (!Host.isApp) { return Promise.resolve(function () {}); }
    return T.event.listen('engine-log', function (e) { cb(String(e.payload)); });
  };
  /* images: {"maps/x.png": base64} */
  function fileList(images) {
    return Object.keys(images || {}).map(function (k) { return { name: k, data: images[k] }; });
  }
  Host.buildPdf = function (job, tex, images, progress) {
    return invoke('build_pdf', { job: job, tex: tex, images: fileList(images), progress: !!progress });
  };
  /* V3.46: ask the build that is running now to stop; its buildPdf result then has stopped: true */
  Host.stopBuild = function () { return invoke('stop_build'); };
  Host.makeSourceZip = function (base, tex, images) {
    return invoke('make_source_zip', { base: base, tex: tex, images: fileList(images) });
  };
  Host.readZip = function (b64) { return invoke('read_zip', { data: b64 }); };
  Host.pickFolder = function (start) {
    if (!Host.isApp) { return Promise.resolve(null); }
    var opts = { directory: true, multiple: false, title: 'Choose where to save the PDF and the source zip' };
    if (start) { opts.defaultPath = start; }
    return T.dialog.open(opts);
  };
  Host.filesExist = function (folder, names) { return invoke('files_exist', { folder: folder, names: names }); };
  Host.saveFiles = function (folder, files) { return invoke('save_files', { folder: folder, files: files }); };
  Host.showInFolder = function (path) { return invoke('show_in_folder', { path: path }); };
  /* browser fallback: a normal download */
  Host.download = function (name, b64, mime) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Host.b64ToBytes(b64)], { type: mime || 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  };
  Host.onCloseRequested = function (shouldBlock) {
    if (!Host.isApp || !T.window || !T.window.getCurrentWindow) {
      window.addEventListener('beforeunload', function (e) { if (shouldBlock()) { e.preventDefault(); e.returnValue = ''; } });
      return;
    }
    T.window.getCurrentWindow().onCloseRequested(function (event) {
      var msg = shouldBlock();
      if (msg && !window.confirm(msg)) { event.preventDefault(); }
    });
  };

  /* V3.45: close this window at once, without the "unfinished changes" question (the "already open" warning uses it).
     destroy() is allowed in capabilities/main.json; the shell ends the app when its window is destroyed. */
  Host.closeWindow = function () {
    if (!Host.isApp || !T.window || !T.window.getCurrentWindow) { window.close(); return Promise.resolve(); }
    var w = T.window.getCurrentWindow();
    return w.destroy().catch(function () { return w.close(); });
  };

  root.Host = Host;
}(window));
````

## B4. `src-tauri/src/main.rs`

````rust
// Document Control Editor (formerly QMS Editor) - desktop shell (Tauri 2, Windows).
//
// One portable .exe. Everything the editor needs is inside it:
//   * the pages of the editor (ui/, embedded by Tauri)
//   * the PDF engine Tectonic (resources/tectonic.exe, extracted once to
//     %LOCALAPPDATA%\Document-Control-Editor\engine on first start - no admin rights)
//   * the document class, turtle diagram, Doosan | Bobcat logo and the Carlito fonts
// Documents are NOT stored by the app: a .tex (or <name>_source.zip) comes in, a .pdf and a
// <name>_source.zip go out, saved to a folder on the PC.
//
// Local only (V3.3): the app has no SharePoint connection and opens no web pages. Users download
// the _source.zip from SharePoint and upload the PDF and the updated _source.zip back by hand.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, Cursor, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::sync::atomic::{AtomicBool, Ordering}; // V3.46: the Stop request flag
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

// ---------------------------------------------------------------- embedded files
static TECTONIC: &[u8] = include_bytes!("../resources/tectonic.exe");
static CLS: &[u8] = include_bytes!("../../ui/templates/doosanqms.cls");
static TURTLE: &[u8] = include_bytes!("../../ui/templates/turtle.tex");
static LOGO: &[u8] = include_bytes!("../../ui/brand/doosan-bobcat-logo.png");
static FONTS: &[(&str, &[u8])] = &[
    ("Carlito-Regular.ttf", include_bytes!("../resources/brand/fonts/Carlito-Regular.ttf")),
    ("Carlito-Bold.ttf", include_bytes!("../resources/brand/fonts/Carlito-Bold.ttf")),
    ("Carlito-Italic.ttf", include_bytes!("../resources/brand/fonts/Carlito-Italic.ttf")),
    ("Carlito-BoldItalic.ttf", include_bytes!("../resources/brand/fonts/Carlito-BoldItalic.ttf")),
];

const BUILD_TIMEOUT: Duration = Duration::from_secs(900); // the first build on a PC downloads packages
const MAX_FILE: usize = 40 * 1024 * 1024;
// V3.46: set by stop_build, read by the build that is running now
static STOP_BUILD: AtomicBool = AtomicBool::new(false);

// ---------------------------------------------------------------- folders
fn local_appdata() -> PathBuf {
    if let Ok(p) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(p);
    }
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
    PathBuf::from(home).join(".local").join("share")
}
fn data_dir() -> PathBuf {
    local_appdata().join("Document-Control-Editor")
}
fn engine_path() -> PathBuf {
    let name = if cfg!(windows) { "tectonic.exe" } else { "tectonic" };
    data_dir().join("engine").join(name)
}
/// V3.5: own package cache for the renamed app. The QMS Editor (up to V3.46) used QMS-Editor and QMS-TeX;
/// those folders are left alone (an older copy may still be in use) - users can delete them by hand.
fn tex_cache_dir() -> PathBuf {
    local_appdata().join("Document-Control-Editor-TeX")
}
fn settings_path() -> PathBuf {
    data_dir().join("settings.json")
}
fn engine_ready() -> bool {
    match fs::metadata(engine_path()) {
        Ok(m) => m.len() == TECTONIC.len() as u64,
        Err(_) => false,
    }
}
// V3.45: one private work folder per running app (jobs\w<process id>). A locked window.lock
// inside it tells other copies of the app that the folder is in use.
struct Instance {
    dir: PathBuf,
    others: usize,
    _lock: Option<fs::File>,
}
static INSTANCE: std::sync::OnceLock<Instance> = std::sync::OnceLock::new();

/// V3.45: open a file so that no other program can open it while we hold it.
#[cfg(windows)]
fn open_exclusive(path: &Path) -> std::io::Result<fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).share_mode(0).open(path)
}
#[cfg(not(windows))]
fn open_exclusive(path: &Path) -> std::io::Result<fs::File> {
    fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).open(path)
}

/// V3.45: Some(true) = another running app uses this folder, Some(false) = left over, None = unknown.
#[cfg(windows)]
fn folder_in_use(dir: &Path) -> Option<bool> {
    // a missing lock file is simply created here and opens fine: the folder is left over
    match open_exclusive(&dir.join("window.lock")) {
        Ok(_) => Some(false), // its app has closed; the file is closed again right here
        Err(e) if e.raw_os_error() == Some(32) => Some(true), // sharing violation: still open
        Err(_) => None,
    }
}
#[cfg(not(windows))]
fn folder_in_use(_dir: &Path) -> Option<bool> {
    None // no sharing lock here: count nothing, remove nothing
}

/// V3.45: made once per process; clears folders of closed apps and counts the other open ones.
fn instance() -> &'static Instance {
    INSTANCE.get_or_init(|| {
        let root = data_dir().join("jobs");
        let _ = fs::create_dir_all(&root);
        let mut others = 0;
        if let Ok(entries) = fs::read_dir(&root) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                match folder_in_use(&path) {
                    Some(true) => others += 1,
                    Some(false) => {
                        let _ = fs::remove_dir_all(&path);
                    }
                    None => {}
                }
            }
        }
        let dir = root.join(format!("w{}", std::process::id()));
        // another copy started at the same moment may be checking this folder right now: try a few times
        let mut lock = None;
        for _ in 0..3 {
            let _ = fs::create_dir_all(&dir);
            if let Ok(f) = open_exclusive(&dir.join("window.lock")) {
                lock = Some(f);
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        Instance { dir, others, _lock: lock }
    })
}

fn user_name() -> String {
    std::env::var("USERNAME").or_else(|_| std::env::var("USER")).unwrap_or_default()
}
fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Could not create {}: {}", parent.display(), e))?;
    }
    let tmp = path.with_extension("saving");
    // V3.45: the old file is not removed first - rename replaces it. On failure the temporary file goes.
    let result = fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, path));
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Could not write {}: {}", path.display(), e));
    }
    Ok(())
}

#[derive(Deserialize, Serialize, Clone)]
struct FileIn {
    name: String,
    data: String, // base64
}

/// Only plain names like "maps/QMS-022_A.png" may be written into a job folder.
fn safe_rel(name: &str) -> Option<String> {
    let n = name.replace('\\', "/");
    if n.is_empty() || n.starts_with('/') || n.contains("..") || n.contains(':') {
        return None;
    }
    if !n.chars().all(|c| c.is_ascii_alphanumeric() || "._-/ ()".contains(c)) {
        return None;
    }
    Some(n)
}
fn safe_job(job: &str) -> String {
    let s: String = job.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    if s.is_empty() { "document".into() } else { s.chars().take(60).collect() }
}

// ---------------------------------------------------------------- settings / info
/// Version as people see it: 2.9.0 -> "2.9" (feature release), 2.9.1 -> "2.91" (bug fix).
/// Matches the "Document Control Editor - V#.#.exe" file name made by build.ps1.
fn display_version() -> String {
    let (major, minor, patch) = (env!("CARGO_PKG_VERSION_MAJOR"), env!("CARGO_PKG_VERSION_MINOR"), env!("CARGO_PKG_VERSION_PATCH"));
    if patch == "0" { format!("{}.{}", major, minor) } else { format!("{}.{}{}", major, minor, patch) }
}

#[tauri::command]
fn app_info() -> Value {
    let settings = fs::read_to_string(settings_path())
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .unwrap_or_else(|| json!({}));
    json!({
        "version": display_version(),
        "user": user_name(),
        "engine_ready": engine_ready(),
        "settings": settings,
        "data_dir": data_dir().to_string_lossy(),
        "other_windows": instance().others, // V3.45: other copies of the app running now
    })
}

#[tauri::command]
fn save_settings(settings: Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    write_atomic(&settings_path(), text.as_bytes())
}

/// Put the PDF engine in place (first start, or after an update of the app).
#[tauri::command]
async fn install_engine() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(|| {
        if !engine_ready() {
            write_atomic(&engine_path(), TECTONIC)?;
        }
        fs::create_dir_all(tex_cache_dir()).map_err(|e| e.to_string())?;
        Ok(json!({ "engine": engine_path().to_string_lossy(), "cache": tex_cache_dir().to_string_lossy() }))
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- building
fn prepare_job(job: &str, tex: &str, images: &[FileIn]) -> Result<PathBuf, String> {
    let dir = instance().dir.join(safe_job(job)); // V3.45: this app's own work folder
    fs::create_dir_all(dir.join("brand").join("fonts")).map_err(|e| e.to_string())?;
    let _ = fs::remove_dir_all(dir.join("maps"));
    fs::create_dir_all(dir.join("maps")).map_err(|e| e.to_string())?;
    fs::write(dir.join("doosanqms.cls"), CLS).map_err(|e| e.to_string())?;
    fs::write(dir.join("turtle.tex"), TURTLE).map_err(|e| e.to_string())?;
    fs::write(dir.join("brand").join("doosan-bobcat-logo.png"), LOGO).map_err(|e| e.to_string())?;
    for (name, bytes) in FONTS {
        let p = dir.join("brand").join("fonts").join(name);
        if fs::metadata(&p).map(|m| m.len() as usize != bytes.len()).unwrap_or(true) {
            fs::write(&p, bytes).map_err(|e| e.to_string())?;
        }
    }
    for img in images {
        let rel = safe_rel(&img.name).ok_or_else(|| format!("The picture name {} is not allowed.", img.name))?;
        let bytes = B64.decode(img.data.as_bytes()).map_err(|_| format!("The picture {} could not be read.", img.name))?;
        let p = dir.join(&rel);
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&p, bytes).map_err(|e| e.to_string())?;
    }
    for old in ["document.pdf", "document.log"] {
        let _ = fs::remove_file(dir.join(old));
    }
    fs::write(dir.join("document.tex"), tex.as_bytes()).map_err(|e| e.to_string())?;
    Ok(dir)
}

// V3.46: returns (ok, engine output, stopped by the user)
fn run_engine(app: &AppHandle, dir: &Path, progress: bool) -> (bool, String, bool) {
    if !engine_ready() {
        if let Err(e) = write_atomic(&engine_path(), TECTONIC) {
            return (false, format!("The PDF engine could not be set up: {}", e), false); // V3.46: not stopped
        }
    }
    let mut cmd = Command::new(engine_path());
    cmd.arg("--keep-logs")
        .arg("document.tex")
        .current_dir(dir)
        .env("TECTONIC_CACHE_DIR", tex_cache_dir())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: no black console window
    }
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return (false, format!("The PDF engine could not be started: {}", e), false), // V3.46: not stopped
    };
    let output = Arc::new(Mutex::new(String::new()));
    let mut readers = Vec::new();
    for stream in [child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
                   child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>)]
        .into_iter()
        .flatten()
    {
        let out = output.clone();
        let app = app.clone();
        readers.push(std::thread::spawn(move || {
            for line in BufReader::new(stream).lines().map_while(Result::ok) {
                if progress {
                    let _ = app.emit_to("main", "engine-log", line.clone());
                }
                if let Ok(mut o) = out.lock() {
                    o.push_str(&line);
                    o.push('\n');
                }
            }
        }));
    }
    let start = Instant::now();
    let mut stopped = false; // V3.46: true when the user pressed Stop
    let status = loop {
        match child.try_wait() {
            Ok(Some(st)) => break Some(st),
            Ok(None) => {
                // V3.46: the user asked to stop this build
                if STOP_BUILD.swap(false, Ordering::SeqCst) {
                    let _ = child.kill();
                    let _ = child.wait();
                    stopped = true;
                    break None;
                }
                if start.elapsed() > BUILD_TIMEOUT {
                    let _ = child.kill();
                    let _ = child.wait();
                    break None;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            Err(_) => break None,
        }
    };
    for r in readers {
        let _ = r.join();
    }
    let mut text = output.lock().map(|o| o.clone()).unwrap_or_default();
    match status {
        Some(st) => (st.success(), text, false), // V3.46: finished, not stopped
        None if stopped => {
            // V3.46: stopped by the user, not a timeout
            text.push_str("\nThe build was stopped.\n");
            (false, text, true)
        }
        None => {
            text.push_str(&format!("\nThe PDF engine did not finish within {} seconds and was stopped.\n", BUILD_TIMEOUT.as_secs()));
            (false, text, false) // V3.46: timed out, not stopped by the user
        }
    }
}

/// V3.46: asks the build that is running now to stop.
#[tauri::command]
fn stop_build() {
    STOP_BUILD.store(true, Ordering::SeqCst);
}

/// .tex text + pictures -> PDF. Returns { ok, pdf (base64), log (TeX log), output (engine messages), seconds, stopped (true when the user stopped it) }.
/// V3.46: added "stopped".
#[tauri::command]
async fn build_pdf(app: AppHandle, job: String, tex: String, images: Vec<FileIn>, progress: Option<bool>) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        STOP_BUILD.store(false, Ordering::SeqCst); // V3.46: an old Stop must not stop this build
        let start = Instant::now();
        let dir = prepare_job(&job, &tex, &images)?;
        let (ok, output, stopped) = run_engine(&app, &dir, progress.unwrap_or(false)); // V3.46: also says whether the user stopped it
        let log = fs::read(dir.join("document.log")).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default();
        let pdf = fs::read(dir.join("document.pdf")).ok();
        let good = ok && pdf.is_some();
        Ok(json!({
            "ok": good,
            "pdf": if good { B64.encode(pdf.unwrap()) } else { String::new() },
            "log": log,
            "output": output,
            "seconds": start.elapsed().as_secs_f64(),
            "stopped": stopped, // V3.46
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// <name>_source.zip: the .tex, every picture, and the files needed to rebuild it with TeX.
#[tauri::command]
async fn make_source_zip(base: String, tex: String, images: Vec<FileIn>) -> Result<String, String> {
    // V3.45: runs off the UI thread so the window does not freeze with large pictures.
    tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        use zip::write::SimpleFileOptions;
        let mut buf = Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            let opt = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
            let mut add = |name: &str, bytes: &[u8]| -> Result<(), String> {
                z.start_file(name, opt.clone()).map_err(|e| e.to_string())?;
                z.write_all(bytes).map_err(|e| e.to_string())
            };
            let base = safe_rel(&base).filter(|b| !b.contains('/')).unwrap_or_else(|| "document".into());
            add(&format!("{}.tex", base), tex.as_bytes())?;
            for img in &images {
                let rel = safe_rel(&img.name).ok_or_else(|| format!("The picture name {} is not allowed.", img.name))?;
                let bytes = B64.decode(img.data.as_bytes()).map_err(|_| format!("The picture {} could not be read.", img.name))?;
                add(&rel, &bytes)?;
            }
            add("doosanqms.cls", CLS)?;
            add("turtle.tex", TURTLE)?;
            add("brand/doosan-bobcat-logo.png", LOGO)?;
            z.finish().map_err(|e| e.to_string())?;
        }
        Ok(B64.encode(buf.into_inner()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Open a <name>_source.zip: returns its .tex files and pictures (maps/...).
#[tauri::command]
async fn read_zip(data: String) -> Result<Vec<FileIn>, String> {
    // V3.45: runs off the UI thread so the window does not freeze with large pictures.
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<FileIn>, String> {
        let bytes = B64.decode(data.as_bytes()).map_err(|_| "The zip file could not be read.".to_string())?;
        let mut z = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| "This is not a valid .zip file.".to_string())?;
        let mut out = Vec::new();
        for i in 0..z.len() {
            let mut f = z.by_index(i).map_err(|e| e.to_string())?;
            if f.is_dir() {
                continue;
            }
            let name = f.name().replace('\\', "/");
            let lower = name.to_lowercase();
            let wanted = (lower.ends_with(".tex") && !lower.ends_with("turtle.tex"))
                || ((lower.starts_with("maps/") || lower.contains("/maps/"))
                    && [".png", ".jpg", ".jpeg", ".pdf"].iter().any(|e| lower.ends_with(e)));
            if !wanted || f.size() as usize > MAX_FILE {
                continue;
            }
            let mut b = Vec::new();
            f.read_to_end(&mut b).map_err(|e| e.to_string())?;
            out.push(FileIn { name, data: B64.encode(b) });
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn files_exist(folder: String, names: Vec<String>) -> Vec<String> {
    names.into_iter().filter(|n| Path::new(&folder).join(n).exists()).collect()
}

/// Write the outputs into a folder on the PC (or a synced SharePoint/OneDrive folder).
#[tauri::command]
async fn save_files(folder: String, files: Vec<FileIn>) -> Result<Vec<String>, String> {
    // V3.45: runs off the UI thread so the window does not freeze with large pictures.
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<String>, String> {
        let mut written = Vec::new();
        for f in files {
            let name = safe_rel(&f.name).filter(|n| !n.contains('/')).ok_or_else(|| format!("The file name {} is not allowed.", f.name))?;
            let bytes = B64.decode(f.data.as_bytes()).map_err(|_| format!("{} could not be prepared.", f.name))?;
            let p = Path::new(&folder).join(&name);
            write_atomic(&p, &bytes).map_err(|e| {
                if e.contains("os error 32") || e.contains("denied") {
                    format!("{} could not be saved - it is probably open in another program (close the PDF viewer and try again).", name)
                } else {
                    e
                }
            })?;
            written.push(p.to_string_lossy().into_owned());
        }
        Ok(written)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn show_in_folder(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("explorer").arg(format!("/select,{}", path)).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = path;
    }
    Ok(())
}

// ---------------------------------------------------------------- start
fn main() {
    let _ = instance(); // V3.45: take this app's work-folder lock from the very start
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            app_info,
            save_settings,
            install_engine,
            build_pdf,
            stop_build, // V3.46
            make_source_zip,
            read_zip,
            files_exist,
            save_files,
            show_in_folder
        ])
        .on_window_event(|window, event| {
            // closing the editor window ends the app
            if window.label() == "main" {
                if let tauri::WindowEvent::Destroyed = event {
                    window.app_handle().exit(0);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running the Document Control Editor");
}
````

## B5. `src-tauri: tauri.conf.json`

````json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "Document Control Editor",
  "version": "3.5.0",
  "identifier": "com.doosanbobcat.documentcontroleditor",
  "build": {
    "frontendDist": "../ui"
  },
  "app": {
    "withGlobalTauri": true,
    "windows": [
      {
        "label": "main",
        "title": "Document Control Editor - Doosan Bobcat",
        "width": 1440,
        "height": 920,
        "minWidth": 1024,
        "minHeight": 640,
        "center": true,
        "dragDropEnabled": false
      }
    ],
    "security": {
      "csp": null
    }
  },
  "bundle": {
    "active": false,
    "icon": ["icons/icon.ico", "icons/icon.png"]
  }
}
````

## B5b. `src-tauri: Cargo.toml`

````toml
[package]
name = "qms-editor"
version = "3.5.0"   # shown as V3.5 - see "Version numbers" in ..\README.md
description = "Document Control Editor (formerly QMS Editor) - Doosan Bobcat North America process documents (.tex in, .pdf + source .zip out)"
edition = "2021"
publish = false

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-dialog = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
base64 = "0.22"
zip = { version = "2", default-features = false, features = ["deflate"] }

[features]
# Turned on by the build script (BUILD QMS EDITOR.bat): serve the bundled pages, not a dev server.
custom-protocol = ["tauri/custom-protocol"]

[profile.release]
opt-level = "s"
lto = true
codegen-units = 1
strip = true
panic = "abort"
````

## B5c. `src-tauri: build.rs`

````rust
fn main() {
    // The app's own commands. Each gets an "allow-<name>" permission (underscores become
    // hyphens); capabilities/*.json decide which window may call which command.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "app_info",
            "save_settings",
            "install_engine",
            "build_pdf",
            "stop_build",
            "make_source_zip",
            "read_zip",
            "files_exist",
            "save_files",
            "show_in_folder",
        ]),
    ))
    .expect("failed to run tauri-build");
}
````

## B5d. `src-tauri: capabilities/main.json`

````json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "main",
  "description": "The editor window: every app command, folder/file pickers, closing the window.",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:window:allow-destroy",
    "core:window:allow-close",
    "dialog:default",
    "allow-app-info",
    "allow-save-settings",
    "allow-install-engine",
    "allow-build-pdf",
    "allow-stop-build",
    "allow-make-source-zip",
    "allow-read-zip",
    "allow-files-exist",
    "allow-save-files",
    "allow-show-in-folder"
  ]
}
````

## B6. `ui/templates/doosanqms.cls`

````latex
% =====================================================================
%  doosanqms.cls  --  Doosan Bobcat North America QMS process standard
%  Engine: Tectonic (XeTeX).  Used by every .tex file the Document Control Editor
%  writes; users never edit this file.
%  v3.2 (11 Nov 2026): Section line optional; footer classification line.
%  v2.0 (22 Oct 2026): new Doosan logo (Endeavour Blue) in the combined
%  Doosan | Bobcat header logo; accent colour = Doosan Endeavour Blue.
%
%  Page:    US Letter, 0.6 in margins.
%  Header:  logo | Title / Owner / Location (/ Dept) | (Section /) Rev Date / Page x of y
%  Footer:  three document-control lines; the third is the classification.
%  Fonts:   Calibri (Windows) -> Carlito (brand/fonts) fallback.
%           TeX ligatures are OFF: text prints exactly as typed
%           ("--" stays two hyphens; Word's real dashes arrive as Unicode).
%           Font ligatures (Calibri joins "ti", "ft") are OFF too, as in Word.
%           No automatic hyphenation (Word does not hyphenate these documents).
%
%  Before \documentclass the caller may define:
%    \QMSroot        folder holding brand/ (logo, fonts); the QMS Editor writes ./
%    \QMSaccenthex   \QMSinkhex  \QMSmutedhex   (6-digit hex, no #) --
%                    (the QMS Editor passes the brand colours)
%
%  Header data (preamble):  \qmsTitle{} \qmsOwner{} \qmsLocation{} \qmsDept{}
%                           \qmsSection{} \qmsRevDate{}  (printed as given;
%                           Dept and Section only when not empty)
%                           \qmsClassification{}  (third footer line, V3.2)
%  Body macros:   \qmsbanner{banner}{purpose}   \qmsbar{heading}   \qmssubbar{heading}
%                 qmstable{colspec}{header cells}  qmstable*{colspec}  (long tables, break across pages)
%                 qmsgrid{colspec}  (tabularx, one block)   \qmscol{fraction}  L{width} column type
%                 qmsbullets (list)    \qmstablesize{pt}{baseline pt} (next tables)
%                 \appendiximage{letter}{title}{file}{caption}
%                 \appendixplaceholder{letter}{title}{site}{owner notice}
%                 \qmsappendixhead{letter}{title}   (new page, bar, link target qms:app:<letter>)
%                 \qmsimage[max height]{file}{caption}   \qmsmissingimage{file}
%                 \qmsfigureplaceholder{title}{owner notice}
%                 landscape environment (pdflscape) for wide tables
%                 \qmshref{\qmsurlX}{text}   link (address defined by the QMS Editor)
% =====================================================================
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{doosanqms}[2026/11/11 v3.2 Doosan Bobcat NA QMS process standard]
\LoadClass[11pt,letterpaper]{article}

% ---- caller settings (defaults = Doosan brand colours, 22 Oct 2026) ----
\providecommand\QMSroot{./}
\providecommand\QMSaccenthex{005EB8}
\providecommand\QMSinkhex{211D1E}
\providecommand\QMSmutedhex{BBBCC1}

% ---- page geometry ----
\RequirePackage[letterpaper,margin=0.6in,includehead,includefoot,
  headheight=68pt,headsep=10pt,footskip=30pt]{geometry}% 68pt: room for the 4-line header with Dept

% ---- colours ----
\RequirePackage[table]{xcolor}
\edef\qms@tmp{%
  \noexpand\definecolor{qmsaccent}{HTML}{\QMSaccenthex}%
  \noexpand\definecolor{qmsink}{HTML}{\QMSinkhex}%
  \noexpand\definecolor{qmsmuted}{HTML}{\QMSmutedhex}}
\qms@tmp
\colorlet{qmstint}{qmsaccent!10}
\colorlet{qmslabel}{qmsink!65}

% ---- fonts: Calibri, else bundled Carlito; no TeX ligatures ----
\RequirePackage{fontspec}
\edef\qms@carlito{\noexpand\setmainfont{Carlito}[Path=\QMSroot brand/fonts/,
  Extension=.ttf, UprightFont=*-Regular, BoldFont=*-Bold, ItalicFont=*-Italic,
  BoldItalicFont=*-BoldItalic, Ligatures={TeXOff,CommonOff}]}
\IfFontExistsTF{Calibri}
  {\setmainfont{Calibri}[Ligatures={TeXOff,CommonOff}]\def\qmsfontname{Calibri}}
  {\qms@carlito\def\qmsfontname{Carlito}}

% ---- packages ----
\RequirePackage{graphicx}
\RequirePackage{array}
\RequirePackage{longtable}
\RequirePackage{tabularx}
\RequirePackage{fancyhdr}
\RequirePackage{lastpage}
\RequirePackage{enumitem}
\RequirePackage{needspace}
\RequirePackage{tikz}
\RequirePackage{pdflscape}
\RequirePackage{refcount}
\RequirePackage{hyperref}
\hypersetup{colorlinks=true, linkcolor=qmsink, urlcolor=qmsaccent,
  pdfcreator={Document Control Editor (Tectonic)}}
% \qmshref{\qmsurlX}{text}: link whose address the QMS Editor stored in \qmsurlX
% (address characters & # % _ $ kept as plain characters, so it works in any argument)
\newcommand\qmshref[2]{\expandafter\href\expandafter{#1}{#2}}

% ---- body text ----
\setlength\parindent{0pt}
\setlength\parskip{4pt plus 1pt}
\hyphenpenalty=10000 % never hyphenate automatically (a typed "-" may still break)
\emergencystretch=2em
\newcommand\qms@ifnotempty[2]{\if\relax\detokenize{#1}\relax\else#2\fi}

% ---- header data ----
\newcommand\qms@title{}\newcommand\qms@owner{}\newcommand\qms@location{}
\newcommand\qms@dept{}\newcommand\qms@deptrow{}
\newcommand\qms@section{}\newcommand\qms@sectionrow{}\newcommand\qms@revdate{}
\newcommand\qmsTitle[1]{\renewcommand\qms@title{#1}}
\newcommand\qmsOwner[1]{\renewcommand\qms@owner{#1}}
\newcommand\qmsLocation[1]{\renewcommand\qms@location{#1}}
\newcommand\qmsSection[1]{% printed only when not empty (V3.2)
  \renewcommand\qms@section{#1}%
  \if\relax\detokenize{#1}\relax\renewcommand\qms@sectionrow{}%
  \else\renewcommand\qms@sectionrow{\qms@label{Section:}&\qms@section\\}\fi}
\newcommand\qmsRevDate[1]{\renewcommand\qms@revdate{#1}}
\newcommand\qmsDept[1]{% printed only when not empty
  \renewcommand\qms@dept{#1}%
  \if\relax\detokenize{#1}\relax\renewcommand\qms@deptrow{}%
  \else\renewcommand\qms@deptrow{\\\qms@label{Dept:}&\qms@dept}\fi}
\newcommand\qms@label[1]{{\color{qmslabel}\bfseries #1}}

% ---- footer text (verbatim from the QMS-022 Word original) ----
\newcommand\qms@footA{Use of a superseded or obsolete document is prohibited. It is the user’s responsibility to verify this document is current prior to each use.}
\newcommand\qms@footB{Printed Copies are Uncontrolled}
% third line = the document's classification (V3.2; default = the most restrictive)
\newcommand\qms@footC{CONFIDENTIAL | AUTHORIZED USE ONLY}
\newcommand\qmsFooter[3]{\renewcommand\qms@footA{#1}\renewcommand\qms@footB{#2}\renewcommand\qms@footC{#3}}
\newcommand\qmsClassification[1]{\qms@ifnotempty{#1}{\renewcommand\qms@footC{#1}}}

% ---- header / footer layout ----
\newcommand\qms@headerblock{%
  \begin{minipage}[b]{\headwidth}%
    \fontsize{9}{11}\selectfont\color{qmsink}%
    \begin{minipage}[c]{1.9in}%
      \includegraphics[width=1.85in]{\QMSroot brand/doosan-bobcat-logo.png}%
    \end{minipage}\hfill
    \begin{minipage}[c]{3.5in}\renewcommand\arraystretch{1.1}%
      \begin{tabular}{@{}l@{\hspace{5pt}}>{\raggedright\arraybackslash}p{2.95in}@{}}
        \qms@label{Title:}&\textbf{\qms@title}\\
        \qms@label{Owner:}&\qms@owner\\
        \qms@label{Location:}&\qms@location\qms@deptrow
      \end{tabular}%
    \end{minipage}\hfill
    \begin{minipage}[c]{1.65in}\renewcommand\arraystretch{1.1}%
      \begin{tabular}{@{}l@{\hspace{5pt}}>{\raggedright\arraybackslash}p{1.05in}@{}}
        \qms@sectionrow
        \qms@label{Rev Date:}&\qms@revdate\\
        \qms@label{Page:}&\thepage\ of \pageref*{LastPage}
      \end{tabular}%
    \end{minipage}\par
    \vspace{4pt}{\color{qmsaccent}\rule{\headwidth}{1.5pt}}%
  \end{minipage}}

\newcommand\qms@footerblock{%
  \parbox[t]{\headwidth}{\centering\fontsize{8}{9.6}\selectfont\bfseries\color{qmsink}%
    \qms@footA\\\qms@footB\\\qms@footC}}

\pagestyle{fancy}
\fancyhf{}
\fancyhead[C]{\qms@headerblock}
\fancyfoot[C]{\qms@footerblock}
\renewcommand\headrulewidth{0pt}
\renewcommand\footrulewidth{0.6pt}
\renewcommand\footrule{{\vskip-\footruleskip\vskip-\footrulewidth
  \color{qmsmuted}\hrule\@width\headwidth\@height\footrulewidth\vskip\footruleskip}}

% ---- banner, section bars ----
\newcommand\qmsbanner[2]{% #1 standard banner, #2 purpose paragraph
  \par\noindent\colorbox{qmstint}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%
    \vspace{5pt}{\centering\color{qmsaccent}\bfseries\fontsize{12.5}{15}\selectfont #1\par}%
    \qms@ifnotempty{#2}{\vspace{5pt}#2\par}\vspace{4pt}}}\par\vspace{8pt}}

\newcommand\qmsbar[1]{% accent-coloured section bar
  \par\addvspace{8pt}\needspace{6\baselineskip}%
  \noindent\colorbox{qmsaccent}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%
    \color{white}\bfseries\fontsize{12}{14}\selectfont\strut #1\strut}}%
  \par\nobreak\vspace{4pt}\@afterheading}

\newcommand\qmssubbar[1]{% sub-heading (process site, second table under a heading)
  \par\addvspace{6pt}\needspace{4\baselineskip}%
  \noindent{\color{qmsaccent}\bfseries\fontsize{11}{13}\selectfont #1}\par\nobreak
  \vspace{1pt}{\color{qmsmuted}\hrule height 0.6pt}\nobreak\vspace{4pt}\@afterheading}

% ---- tables ----
\newcolumntype{L}[1]{>{\raggedright\arraybackslash}p{#1}}
\newlength\qms@tw
\newcommand\qmscol[1]{\dimexpr #1\qms@tw-2\tabcolsep\relax}% column width = fraction of the text width
\setlength\qms@tw{\textwidth}
\newcommand\qmsth[1]{\bfseries #1}% header cell
\newcommand\qms@tsize{9.5}\newcommand\qms@tskip{11.5}
\newcommand\qmstablesize[2]{\renewcommand\qms@tsize{#1}\renewcommand\qms@tskip{#2}}% font size for the next tables (the QMS Editor sets it per table)
\newcommand\qms@tablesetup{%
  \par\fontsize{\qms@tsize}{\qms@tskip}\selectfont
  \setlength\qms@tw{\linewidth}%
  \setlength\LTpre{3pt}\setlength\LTpost{8pt}%
  \setlength\LTleft{0pt}\setlength\LTright{0pt plus 1fill}%
  \renewcommand\arraystretch{1.25}\arrayrulecolor{qmsmuted}}
% Long table with a repeating header row. Rows end with  \\ \hline
\newenvironment{qmstable}[2]{%
  \qms@tablesetup
  \begin{longtable}{#1}
    \hline\rowcolor{qmstint}#2\\\hline\endfirsthead
    \hline\rowcolor{qmstint}#2\\\hline\endhead
}{\end{longtable}\par}
% Long table without a header row (schema: columns = null)
\newenvironment{qmstable*}[1]{%
  \qms@tablesetup
  \begin{longtable}{#1}
    \hline\endfirsthead
    \hline\endhead
}{\end{longtable}\par}
% Small table that stays in one block (tabularx, X columns share the width)
\newenvironment{qmsgrid}[1]{%
  \qms@tablesetup\noindent\tabularx{\linewidth}{#1}}{\endtabularx\par\vspace{6pt}}

% ---- lists ----
\newenvironment{qmsbullets}{%
  \begin{itemize}[leftmargin=14pt,itemsep=1pt,parsep=0pt,topsep=2pt,label=\textbullet]}
  {\end{itemize}}

% ---- appendices ----
\newcommand\qmsappendixhead[2]{% #1 letter, #2 title; link target qms:app:#1
  \clearpage\phantomsection\label{qms:app:#1}\qmsbar{Appendix #1 – #2}}
\let\qms@appendixhead\qmsappendixhead

\newcommand\qmsimage[3][0.78\textheight]{% [max height] file, caption (may be empty)
  \begin{center}
    \includegraphics[width=\linewidth,height=#1,keepaspectratio]{#2}\par
    \qms@ifnotempty{#3}{\vspace{4pt}{\small\itshape\color{qmslabel}#3\par}}%
  \end{center}}

\newcommand\qms@dashedbox[2]{% #1 minimum height, #2 content
  \par\noindent
  \begin{tikzpicture}
    \node[draw=qmsaccent, dashed, line width=1.2pt, rounded corners=8pt,
          fill=qmstint!50, minimum height=#1, text width=\linewidth-40pt,
          inner sep=18pt, align=flush center] {#2};
  \end{tikzpicture}\par}

\newcommand\qmsmissingimage[1]{% picture named in the document but not added in the Document Control Editor yet
  \qms@dashedbox{1.2in}{{\bfseries\color{qmsaccent}Picture not added yet\par}\vspace{6pt}%
    The picture \textbf{#1} was not included. Open the document in the Document Control Editor,
    choose the picture with \textbf{Choose file...}, then build again.\par}}

\newcommand\qmsfigureplaceholder[2]{% #1 title, #2 owner notice
  \qms@dashedbox{1.6in}{{\fontsize{13}{16}\selectfont\bfseries\color{qmsaccent}Figure — To be added\par}%
    \vspace{6pt}{\bfseries #1\par}\qms@ifnotempty{#2}{\vspace{8pt}#2\par}}}

\newcommand\appendiximage[4]{% #1 letter, #2 title, #3 image file, #4 caption (may be empty)
  \qms@appendixhead{#1}{#2}%
  \begin{center}
    \includegraphics[width=\linewidth,height=0.78\textheight,keepaspectratio]{#3}\par
    \qms@ifnotempty{#4}{\vspace{6pt}{\small\itshape\color{qmslabel}#4\par}}%
  \end{center}}

\newcommand\appendixplaceholder[4]{% #1 letter, #2 title, #3 site (may be empty), #4 owner notice
  \qms@appendixhead{#1}{#2}%
  \vspace*{18pt}\par\noindent
  \begin{tikzpicture}
    \node[draw=qmsaccent, dashed, line width=1.2pt, rounded corners=8pt,
          fill=qmstint!50, minimum height=3.6in, text width=\linewidth-40pt,
          inner sep=18pt, align=flush center] {%
      {\fontsize{16}{20}\selectfont\bfseries\color{qmsaccent}Appendix #1 — To be created\par}%
      \vspace{10pt}{\fontsize{12}{15}\selectfont\bfseries #2\par}%
      \qms@ifnotempty{#3}{\vspace{6pt}Site: \textbf{#3}\par}%
      \vspace{12pt}#4\par};
  \end{tikzpicture}\par}

\endinput
````

## B7. `ui/templates/process-standard.tex`

````latex
% =====================================================================
%  process-standard.tex  --  the one QMS document template (v2.0)
%
%  The QMS Editor (ui/core.js) fills this file from the document data and
%  writes <document>.tex. Users never edit this file.
%
%  Fill-in markers (handled by the editor, never seen by TeX). Each marker is
%  wrapped in two at-signs on both sides; they are not written out here
%  because the editor would fill them in this comment too:
%    name or a.b              a value, already converted to safe LaTeX
%    FOR x IN list ... END    repeat for each item of a list
%    IF name ... ELSE ... END (also IF NOT name)
%  A marker line that holds only FOR / IF / ELSE / END disappears completely.
%
%  Order of the PDF: banner + purpose -> turtle (own page 1, omitted when
%  turtle is null) -> sections in file order -> revision history ->
%  one appendix per page.
% =====================================================================
\def\QMSroot{@@root@@}
\def\QMSaccenthex{@@colors.accent@@}
\def\QMSinkhex{@@colors.ink@@}
\def\QMSmutedhex{@@colors.muted@@}
\documentclass{doosanqms}
\input{turtle.tex}

\qmsTitle{@@meta.title@@}
\qmsOwner{@@meta.owner@@}
\qmsLocation{@@meta.location@@}
\qmsDept{@@meta.dept@@}
\qmsSection{@@meta.section@@}
\qmsRevDate{@@meta.rev_date@@}
\qmsClassification{@@meta.footer_classification@@}
\hypersetup{pdftitle={@@pdf_title@@}, pdfsubject={@@doc_id@@}, pdfauthor={@@pdf_owner@@}}
@@urls@@

\begin{document}

\qmsbanner{@@meta.standard_banner@@}
{@@purpose@@}

@@IF turtle@@
\qmsturtle{@@turtle.center@@}
  {@@turtle.tools_equipment@@}
  {@@turtle.inputs@@}
  {@@turtle.methods@@}
  {@@turtle.risks@@}
  {@@turtle.people@@}
  {@@turtle.outputs@@}
  {@@turtle.key_measurables@@}
\label{qms:turtle}
\clearpage
@@END@@
@@FOR s IN sections@@
% ---- section @@s.id@@ (@@s.type@@) ----
@@IF s.is_table@@
@@IF s.landscape@@
\begin{landscape}
@@END@@
@@s.anchor@@
@@IF s.heading@@
\qmsbar{@@s.heading@@}
@@END@@
@@s.size@@
@@IF s.has_columns@@
\begin{qmstable}{@@s.colspec@@}{@@s.header@@}
@@ELSE@@
\begin{qmstable*}{@@s.colspec@@}
@@END@@
@@FOR r IN s.rows@@
@@r@@ \\ \hline
@@END@@
@@IF s.has_columns@@
\end{qmstable}
@@ELSE@@
\end{qmstable*}
@@END@@
@@IF s.landscape@@
\end{landscape}
@@END@@
@@END@@
@@IF s.is_process@@
@@s.anchor@@
@@IF s.heading@@
\qmsbar{@@s.heading@@}
@@END@@
@@FOR p IN s.sites@@
\qmssubbar{@@p.title@@}
@@IF p.summary@@
@@p.summary@@\par
@@END@@
@@IF p.appendix_ref@@
@@p.appendix_ref@@\par
@@END@@
@@END@@
@@END@@
@@IF s.is_bullets@@
@@s.anchor@@
@@IF s.heading@@
\qmsbar{@@s.heading@@}
@@END@@
\begin{qmsbullets}
@@FOR i IN s.items@@
\item\relax{}@@i@@
@@END@@
\end{qmsbullets}
@@END@@
@@IF s.is_free_text@@
@@s.anchor@@
@@IF s.heading@@
\qmsbar{@@s.heading@@}
@@END@@
@@FOR t IN s.paragraphs@@
@@t@@\par
@@END@@
@@END@@
@@IF s.is_figure@@
@@s.anchor@@
@@IF s.heading@@
\qmsbar{@@s.heading@@}
@@END@@
@@IF s.placeholder@@
\qmsfigureplaceholder{@@s.title@@}{@@s.note@@}
@@END@@
@@FOR im IN s.images@@
@@IF im.exists@@
\qmsimage[0.6\textheight]{@@im.file@@}{@@im.caption@@}
@@ELSE@@
\qmsmissingimage{@@im.shown@@}
@@END@@
@@END@@
@@END@@
@@END@@

% ---- revision history (a row is added each time the document is finished) ----
@@rev.anchor@@
\phantomsection\label{qms:rev}
\qmsbar{@@rev.heading@@}
@@IF rev.truncated@@
{\small\itshape\color{qmslabel}@@rev.hidden_note@@\par}
@@END@@
\qmstablesize{9.5}{11.5}
\begin{qmstable}{@@rev.colspec@@}{@@rev.header@@}
@@FOR r IN rev.rows@@
@@r@@ \\ \hline
@@END@@
\end{qmstable}

% ---- appendices: hard content (process maps, figures), one per page ----
@@FOR a IN appendices@@
@@IF a.placeholder@@
\appendixplaceholder{@@a.id@@}{@@a.title@@}{@@a.site@@}{@@a.note@@}
@@ELSE@@
\qmsappendixhead{@@a.id@@}{@@a.title@@}
@@FOR im IN a.images@@
@@IF im.exists@@
\qmsimage[@@a.image_height@@]{@@im.file@@}{@@im.caption@@}
@@ELSE@@
\qmsmissingimage{@@im.shown@@}
@@END@@
@@END@@
@@END@@
@@END@@

% ---- page report for the build checks (log only, nothing printed) ----
\typeout{QMSCHECK: INFO - pages: \getpagerefnumber{LastPage}}
@@IF turtle@@
\typeout{QMSCHECK: INFO - turtle ends on page \getpagerefnumber{qms:turtle}}
@@END@@
\typeout{QMSCHECK: INFO - sections start on page \getpagerefnumber{qms:body}}
@@FOR s IN sections@@
\typeout{QMSCHECK: INFO - section @@s.id@@ on page \getpagerefnumber{qms:sec:@@s.id@@}}
@@END@@
\typeout{QMSCHECK: INFO - revision history on page \getpagerefnumber{qms:rev}}
@@FOR a IN appendices@@
\typeout{QMSCHECK: INFO - appendix @@a.id@@ on page \getpagerefnumber{qms:app:@@a.id@@}}
@@END@@
\end{document}
````

## B8. `ui/templates/new-document.json`

````json
{
  "_note": "Starting point for a NEW document (Create a new document in the QMS Editor). Only standard text is filled in: the banner and purpose paragraph, the most common column headings and the standard owner notice. Everything document-specific is empty.",
  "schema_version": 2,
  "doc_id": "",
  "template": "process-standard",
  "meta": {
    "title": "",
    "owner": "",
    "location": "",
    "dept": null,
    "section": [],
    "rev_date": "",
    "standard_banner": "International Standard Organization 9001:2015 Quality Management System",
    "footer_classification": "CONFIDENTIAL | AUTHORIZED USE ONLY"
  },
  "purpose": "This document defines the current process outlining resource requirements and methods while addressing risks. The intended use of this document is to communicate the process and assist leadership in evaluating opportunities for the continued success of Doosan Bobcat.",
  "turtle": {
    "center": "",
    "tools_equipment": [],
    "inputs": [],
    "methods": [],
    "risks_ref": null,
    "risks": [],
    "people": [],
    "outputs": [],
    "key_measurables": []
  },
  "sections": [
    {
      "id": "process",
      "heading": "Process",
      "type": "process",
      "sites": [
        {
          "site": null,
          "summary": null,
          "appendix": "A"
        }
      ]
    },
    {
      "id": "effectiveness_review",
      "heading": "Process Management – Effectiveness Review",
      "type": "table",
      "columns": [
        "Method of Process Review",
        "Measures"
      ],
      "rows": []
    },
    {
      "id": "roles",
      "heading": "Roles and Responsibilities",
      "type": "table",
      "columns": [
        "Title",
        "Responsibility Description"
      ],
      "rows": []
    },
    {
      "id": "risks",
      "heading": "Risks",
      "type": "table",
      "columns": [
        "Risk",
        "Mitigation"
      ],
      "rows": []
    }
  ],
  "appendices": [
    {
      "id": "A",
      "title": "Process",
      "kind": "process_map",
      "state": "placeholder",
      "owner_note": "Process map to be created by the document owner and linked here."
    }
  ],
  "revision_history": [],
  "revision_print_current_only": false
}
````

