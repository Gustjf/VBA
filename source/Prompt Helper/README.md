# Prompt Helper

**Start here.** This file explains what the project is, where everything lives and how to build it.
If you are an AI about to change something, read `AGENTS.md` next: it holds the rules and the working steps.

Current version: see the `VERSION` file. Status and history: `docs/ROADMAP.md`.

## What it is

One HTML file, `Doosan-Bobcat-Prompt-Helper.html`, that a non-technical colleague at Doosan Bobcat opens with a
double-click. In three screens it produces a prompt they paste into Microsoft Copilot, and it hands them a
PowerPoint template to attach. Copilot then does the work: it builds a branded presentation or step-by-step guide,
or it tests a plan the way the approvers would.

- Works offline. Nothing to install. Nothing is sent anywhere.
- The owner is Gust, in the strategy department (commercial and business strategy).
- It will be demonstrated to a 12-person team in December 2026 (`docs/demo-run-sheet.md`).
- **Nothing has been run in real Copilot yet.** The app is tested; what Copilot does with the prompts is not.

## The three screens

| Step | Screen | What the person does |
|---|---|---|
| 1 | Job | Picks Presentation, Step-by-Step Guide, or Test My Plan (called Pressure-Test My Plan before V0.9992) |
| 2 | Details | Answers four or five short questions. One tap says which Copilot they have: Not sure (the default), Basic or Premium |
| 3 | Prompt | Copies the prompt, downloads the template, follows numbered steps |
| (side door) | More options | Optional, opened from its own card on Details or from "Options" on the Prompt screen; it returns to where it was opened: how many questions Copilot asks (about 3 or up to 10), how Copilot should answer, name and job title. A live example shows the effect |

It is built for someone who has never used an AI: the short path needs no decision they cannot make, and every
extra sits behind "More options".

## Variants and sub-variants (how the prompts are organised)

- **A template for each variant:** the app does not hand out one general template. For each purpose and presenting
  time, and for the guide, it holds a PowerPoint file that already has every slide of the story, in order, on the
  right layout. Each box holds a short instruction in [square brackets], and so do the speaker notes. Copilot only
  replaces the brackets with words. The thinking a strong model can do ahead of time (which slides, in which
  order, what each box is for) was done once, when the templates were written, so that a weak model does not have
  to do it. "Test My Plan" has no template: its result is a chat reply.

- **Variant:** every tap in the app (job, licence, purpose, presenting time, question count, style) picks the text
  that goes into the prompt. Nothing for a choice the person did not make is included.
- **Sub-variant:** the finer choices about the deliverable are not asked in the app. They travel inside the prompt
  as scripted questions ("Step 2: Ask me"): Copilot asks them word for word, one per message, with a, b, c answers
  and "Not sure: you decide". What each answer changes is a separate list in Step 3 ("1a: ...", "1b: ..."), marked
  as for Copilot only. A weak model only has to copy the questions; a strong one gets the same clear branches.
- Every prompt opens with "How this chat goes" (the order of the conversation, turn by turn) and ends by repeating
  where to start, because weaker models otherwise build at once or ask everything in one message.

## Where everything is

```
Prompt Helper/
├── README.md                          this file
├── AGENTS.md                          rules and working steps for an AI changing the project
├── VERSION                            the version number, one line, such as V0.99992. See AGENTS.md for the rule
├── Doosan-Bobcat-Prompt-Helper.html   THE APP. Built by tools/build.py. Never edit it by hand
│
├── src/                               what you edit
│   ├── app.html                       the whole app: styles, the screens, every prompt, all behaviour
│   ├── variants.json                  the slide story of every variant: read by make_variants.py (templates) and build.py (prompts)
│   └── assets/                        logos, the official Microsoft Copilot icon, the slide pictures shown on the job cards,
│                                      and filetypes/ (Microsoft's file-type icons for "Have these ready")
│
├── template/
│   ├── Doosan-Bobcat-Template.pptx    the general template: 17 layouts and 13 sample slides. Built by tools/make_template.py.
│   │                                  The design reference and the source of the pictures on the job cards. Not handed out
│   └── variants/                      one ready-made template for each variant (35 presentations and the guide), built by
│                                      tools/make_variants.py. These are packed into the app. A person gets the one that fits
│                                      their choices, as "Prompt Helper Template - Recommendation 15 min - <date>.pptx". The length "One page"
│                                      gives a single slide with no cover
│
├── tools/                             scripts (Python)
│   ├── build.py                       src + assets + template  ->  the app and a copy in releases/
│   ├── test.py                        drives the built app in a browser and checks it
│   ├── screens.py                     saves a picture of every screen into dist/screens/, to look at
│   ├── backup.py                      saves, lists and restores snapshots (use in place of git)
│   ├── make_zip.py                    one zip of the project, to hand to another AI or person
│   ├── make_screenshots_pdf.py        writes a screenshots-only PDF, one screen per page, to the repo's output/Prompt Helper/
│   ├── make_template.py               rebuilds the general template (the design: slide master and layouts)
│   ├── make_variants.py               builds template/variants/*.pptx from src/variants.json and that design
│   ├── make_templates_pdf.py          writes a PDF of all the templates (shared slide kinds, then each template with its
│   │                                  purpose and trigger) to the repo's output/Prompt Helper/
│   ├── make_thumbs.py                 refreshes the slide pictures after the template changes
│   └── build.bat, test.bat, backup.bat, make_zip.bat   Windows: double-click to run the script of the same name
│
├── docs/
│   ├── ROADMAP.md                     current version, what is done, what is next
│   ├── DECISIONS.md                   every design decision and why, numbered in order. Read before changing behaviour
│   ├── demo-run-sheet.md              the owner's Copilot test script and the 15-minute demo
│   ├── pitch.md                       a short pitch for the tool
│   └── start-a-session-prompt.md      a prompt the owner pastes to start an AI session on this project
│
├── releases/                          one built HTML per version (tools/build.py adds to it; not in the project zip)
├── backups/                           snapshots made by tools/backup.py (appears on first use; not in the project zip)
├── dist/                              zips made by tools/make_zip.py (appears on first use)
└── screenshots/                       real Copilot screenshots, once the owner has taken them (not there yet;
                                       names and what to capture are in docs/demo-run-sheet.md)
```

## How the app is put together

`src/app.html` is a normal HTML page with a few placeholders in double curly braces: `{{VERSION}}`,
`{{DOOSAN_SMALL}}`, `{{BOBCAT_SMALL}}`, `{{COPILOT}}`, `{{FT_PPTX}}` and the other five `{{FT_...}}` file-type icons, `{{TEMPLATES}}` (the packed templates), `{{VARIANTS}}` (`src/variants.json`) and `{{THUMB1}}`, `{{THUMB4}}`, `{{THUMB5}}`,
`{{THUMB10}}`, `{{THUMB11}}`. `tools/build.py` replaces each with the version, a logo, the template or a picture,
encoded as text, so the result is a single file with nothing beside it.

Inside `src/app.html`, top to bottom:

| Part | What it holds | How to find it |
|---|---|---|
| `<style>` | All styling | Section comments such as `/* ---------- job cards ---------- */` |
| `<main>` | The screens: `s1` Job, `s2` Details, `s3` Prompt, and `s4` More options (a side door, not a step) | Search `id="s3"` |
| `PREFS` | The six "how should Copilot answer you" questions on More options, each choice's label, effect line and the line it adds to a prompt | Search `var PREFS` |
| `exampleReply` | The live example on More options. Every choice in `PREFS` needs a branch here, or tapping it changes nothing | Search `function exampleReply` |
| Prompt blocks | `about`, `order` (how the chat goes), `gather` (Step 1), `ask` (Step 2, the scripted sub-variant questions), `changes` (the list in Step 3 of what each answer changes), `look`, `words`, `factRules`, `buildHead`, `handover` | Search `function ask` |
| `KINDS`, `REMEMBER` | For each purpose: the slide story and its two sub-variant questions; the question every presentation gets; the slide count for each presenting time | Search `var KINDS` |
| `FT`, `HAVE` | The file-type icons, and the "Have these ready" list per job and licence: each line with the kinds of file that fit it | Search `var HAVE` |
| `JOBS` | The three jobs: card text, questions, examples, and the `build` function that assembles the prompt (the guide's and the plan test's sub-variant questions live in their `build`) | Search `var JOBS` |
| `tells` | The five plain lines on the prompt card ("Your prompt tells Copilot"), per job, licence and question count. Each must stay true of its prompt | Search `function tells` |
| `runSteps`, `whereArt` | The numbered steps on the last screen, per licence and route, and the drawing of the Copilot chat that shows where the file and the prompt go | Search `function runSteps` |
| Error bar | A small script of its own, first in the page: shows the red bar on any script error | Search `function crash` |
| Render and events | Draws each screen and handles clicks and typing; `say()` tells a screen reader what happened | Search `function show(` |

The page exposes `window.__ph` (`state`, `show(n)`, `promptText()`, `JOBS`) so tests can drive it.

## How to build, test, back up and zip

All commands are run from the `Prompt Helper` folder. On Windows type `py` in place of `python` (the Python
launcher; use `python` only if `py` is not found), or double-click the `.bat` file of the same name in `tools/`.
The `.bat` files were written on Linux and have not been tried on Windows.

| To do this | Run | Needs |
|---|---|---|
| Save a snapshot before changing anything | `python tools/backup.py "what I am about to do"` | Python 3.8+ |
| Build the app | `python tools/build.py` | Python 3.8+ |
| Test the built app | `python tools/test.py` | `pip install playwright` then `python -m playwright install chromium` |
| See what the test covers | open `tools/test.py`: checks 0 to 10 are listed at the top | |
| Look at every screen | `python tools/screens.py`, then open the pictures in `dist/screens/` | playwright, as for the test |
| List or restore snapshots | `python tools/backup.py --list` / `--restore NAME` | Python 3.8+ |
| Zip the project to hand over | `python tools/make_zip.py` | Python 3.8+ |
| Rebuild the design (rare) | `python tools/make_template.py`, then `python tools/make_variants.py` | `pip install python-pptx` |
| Change a slide story or an instruction in the templates | edit `src/variants.json` or `tools/make_variants.py`, then `python tools/make_variants.py` | `pip install python-pptx` |
| Refresh the slide pictures (rare) | `python tools/make_thumbs.py` | python-pptx, Pillow, LibreOffice, pdftoppm |

No Python on the PC? The app can still be changed by editing `src/app.html`, but someone must run
`tools/build.py` before the change appears in `Doosan-Bobcat-Prompt-Helper.html`. See `AGENTS.md`, "If you cannot
run code".

## Test mode (for the owner)

Colleagues always get the plain chat route. The owner is still testing which of three places builds the best
presentation on Premium (a Copilot chat, the Copilot pane in PowerPoint, or Cowork), so a hidden switch offers all
three. To turn it on, **click the version number in the top bar three times**; it then reads "<version> · test" and
the Details screen shows "Where will you paste the prompt?". Three more clicks turn it off. Adding `?test` to the
end of the file's address does the same. Remove the switch once a route is chosen (`docs/ROADMAP.md`, "Next").

## Window sizes

Design for the page area of a real browser window, not the screen. A maximised browser loses about 130 px of
height to its own bars, and Windows display scaling shrinks the rest:

| Screen and scaling | Page area | Result |
|---|---|---|
| 1920x1080 at 100% | about 1920 x 950 | every screen fits |
| 1920x1080 at 125% | about 1536 x 730 | every screen fits (compact layout) |
| 1366x768 at 100% | about 1366 x 640 | every screen fits (compact layout, illustrations hidden) |
| 1920x1080 at 150% | about 1280 x 600 | every screen fits (most compact layout, the line under each heading hidden) |
| Snapped to half a screen | 960, 768 or 683 wide | one column below 900 px; no sideways scroll; some screens scroll down |

The compact layouts are the `@media (max-height: ...)` blocks (860, 760, 660 and 620 px) and the narrow layouts are the
`@media (max-width: ...)` blocks (1100, 900 and 820 px), all in the styles of `src/app.html`. `tools/test.py`
reports the overflow at the four sizes and fails on a sideways scroll at the three half-screen widths. For a demo on a 1080p projector, press F11: in full screen the app scales up 14%.

## Giving the project to an AI

- **An AI that reads zip files or folders:** run `python tools/make_zip.py` and give it
  `dist/Prompt Helper <VERSION> project.zip`.
- **Microsoft Copilot** cannot open zip files. Upload these three, in this order: `README.md`, `AGENTS.md`,
  `src/app.html`. Add `docs/DECISIONS.md` if the change touches behaviour or wording.
- **Colleagues who only use the app** need one file: `Doosan-Bobcat-Prompt-Helper.html`. No zip.

## Things that are easy to get wrong

- The built HTML and `releases/` are outputs. Edit `src/app.html` and rebuild.
- Layout names in the prompts must match the layout names in the template exactly (see `tools/make_template.py`).
- The slides a prompt names and the slides its template holds both come from `src/variants.json`. Change a story
  there, never in `src/app.html`, and run `tools/make_variants.py` before `tools/build.py`. `tools/test.py` check 10
  compares the two for every variant.
- A sub-variant answer may add, move or drop a slide of the ready story. Word it so that it is right whether the
  slide is already there or not ("Add a Three Points slide: their three biggest doubts").
- A table (Scorecard, Steps, Next Steps, Cost and Return, Compare Options) is drawn on its slide; it is not part of a
  layout. Copilot can only get such a slide by copying one that is in the file. So a sub-variant answer may add a
  slide only on a layout made of text boxes (Statement, Three Points); it may move or drop a table slide.
- The licence has three values: `premium`, `basic` and `unsure` ("Not sure", the default). An `unsure` prompt must
  work on both, so anything written for one licence needs a third wording. `tools/test.py` builds all three.
- In `src/app.html` a sub-variant answer is written `what the person sees -> what Copilot changes`. `ask()` puts the
  first part in Step 2 and `changes()` puts the second part in Step 3; the prompt itself never contains `->`. The
  second part may only name layouts and slides that exist in that job's story.
- The longest possible Basic or Not sure prompt is close to the rough 8,000-character limit for Copilot Chat (the
  exact figure is in `docs/ROADMAP.md`, in the entry for the current version).
  Adding text to the prompts, or a longer style line, can break it. `tools/test.py` check 3 measures the true
  maximum, and the app warns a Basic user whose prompt passes 7,600.
- A grid with one column must be written `grid-template-columns:minmax(0,1fr)`, or one long line widens the card
  over its neighbour (decision 61). `tools/test.py` check 4 looks for overlap.
- A choice's effect line must fit on one line beside its question, or the buttons move. `tools/test.py` checks it.
- A change that looks fine in a tall window can force scrolling on a laptop. Check "5 fit" in the test output.
- The Microsoft Copilot icon is Microsoft's own file. Never redraw or recolor it. It sits beside the app's name and
  never among the Doosan and Bobcat logos (decisions 52 and 57).
- The pictures of Copilot on the last screen are drawn illustrations, labelled as such. The real
  screenshots that should replace them are listed in `docs/demo-run-sheet.md`.
- "GPT-6.1 Sol", the Copilot labels and the file limits came from web research in November 2026, not from the
  owner's PC. Treat them as unconfirmed until the owner checks them.
