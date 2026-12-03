# Instructions for an AI working on the Prompt Helper

Read `README.md` first. Then follow this file. It assumes you have **no git**: snapshots in `backups/` are the
history, and `docs/ROADMAP.md` is the log.

## Before you change anything

1. **Read** `docs/ROADMAP.md` (current version, what is next) and `docs/DECISIONS.md` (why things are as they are).
2. **Ask the owner first.** He wants to be interviewed about a request before any file changes: one short question
   at a time, each with your recommended answer. Look things up in the files instead of asking where you can.
   Do not edit until he says "go". Small, exact requests ("rename this label to X") need no interview.
3. **Save a snapshot:** `python tools/backup.py "before <what you are about to do>"`.

## Making a change

1. Edit **`src/app.html`** (`src/variants.json` for a slide story; `tools/make_variants.py` for the instructions in the
   templates; `tools/make_template.py` only if the design must change).
   Never edit `Doosan-Bobcat-Prompt-Helper.html` or anything in `releases/`: both are overwritten by the build.
2. **Raise the version** in the `VERSION` file, the only place it is set. Until the owner has tested in real
   Copilot, every change adds one thousandth: V0.993, then V0.994 (after V0.999, one ten-thousandth: V0.9991; after V0.9999, one hundred-thousandth: V0.99991). V1.0 is the first tested release; after it a
   fix adds a hundredth and a feature adds a tenth. (Decision 45.) No other file needs the number changed except
   the two lines named in step 6.
3. If a slide story or a template instruction changed: `python tools/make_variants.py`. If the design changed:
   `python tools/make_template.py`, then `python tools/make_variants.py`, then `python tools/make_thumbs.py`.
4. **Build:** `python tools/build.py`.
5. **Test:** `python tools/test.py`. Every line must say PASS, and "5 fit" must show +0 everywhere. Then run
   `python tools/screens.py` and look at the pictures it writes to `dist/screens/`. If you cannot view pictures,
   say so to the owner and ask him to look: the test cannot judge whether something looks right.
6. **Write it down:**
   - `docs/ROADMAP.md`: update "Current version" at the top and add one entry to the "Done" list.
   - `docs/demo-run-sheet.md`: update the version in its first line.
   - `docs/DECISIONS.md`: add a decision only when you change a rule or how the app behaves. Renaming one label
     under the existing rules needs no decision. A new decision takes the next number and goes at the end of the list.
   - `README.md`: update it if you moved, added or removed a file.
7. **Save a second snapshot:** `python tools/backup.py "after <what you did>"`. It is the state to return to if the
   next change goes wrong.
8. **Tell the owner** plainly what changed, what you tested, and what you could not test.

## If you cannot run code

Some assistants cannot run Python. Then:

- **Snapshot by hand:** ask the owner to copy `src`, `tools`, `docs`, `template`, `VERSION`, `README.md` and
  `AGENTS.md` into a new folder `backups/<VERSION> <date> <note>/` before you start. `backup.py --list` names such
  folders, but only zip snapshots can be restored by the tool: a hand-made one is restored by copying it back.
- Give the owner the **complete new text** of `src/app.html`, or exact find-and-replace pairs: the text to find,
  copied exactly, and the text to put in its place.
- Tell him to run `python tools/build.py` and `python tools/test.py`, and to send you the test output.
- Say clearly: "This change is NOT built and NOT tested until you run those two commands."
- Never hand over a hand-edited `Doosan-Bobcat-Prompt-Helper.html`. It is about 800 KB of mostly encoded pictures and templates, and an
  edit to it is lost at the next build.

## Backups and going back

| Need | Command |
|---|---|
| Save now | `python tools/backup.py "note"` |
| See what exists | `python tools/backup.py --list` |
| Go back | `python tools/backup.py --restore "part of the snapshot name"`, then `python tools/build.py` |

- A snapshot holds `VERSION`, `README.md`, `AGENTS.md`, `src/`, `tools/`, `docs/` and `template/`.
- Restoring first saves the current state as "before restore", so going back can itself be undone.
- Restore replaces exactly what the snapshot holds, including files added inside those folders since. Anything else
  (a new top-level folder, `releases/`) is left alone. If a file is in use, nothing is changed and it says so.
- Restore by a short part of the name or by the time: notes keep only letters, digits, spaces, "_" and "-", and 40
  characters, so `--restore "before the wording"` works and a name with a colon does not.
- After going back: run `tools/build.py` and `tools/test.py`; delete the abandoned version's file from `releases/`;
  reuse its version number; and add a line to `docs/ROADMAP.md` saying what was undone and why, because the restored
  roadmap no longer mentions it.
- Never delete snapshots. They are small (about 350 KB each).
- `releases/` keeps the built app for every version built on this PC. To see an old version, open its file there.

## Handing the project on

- `python tools/make_zip.py` writes `dist/Prompt Helper <VERSION> project.zip`: everything needed to understand,
  build and change the app, in one folder named `Prompt Helper`.
- `python tools/make_zip.py --all` adds every old release and every snapshot.
- Microsoft Copilot cannot open zip files; see "Giving the project to an AI" in `README.md`.

## Rules that must not be broken

These come from `docs/DECISIONS.md`. The number in brackets is the decision.

**The product**
- One self-contained HTML file. Works offline. No install, no sign-in, nothing sent anywhere. (defaults)
- Copilot does the work. The app only hands over a prompt and a template; it never builds slides itself. (15)
- Premium is the focus; Basic is best effort. (18)
- Doosan blue `#005EB8`, the Doosan logo then the Bobcat logo, never redrawn or recolored. (ROADMAP ground rules)
- The Microsoft Copilot icon appears where the app points at Copilot and beside the app's name, always unchanged.
  It never joins the Doosan and Bobcat logos at the left of the top bar. (52, 57)

**Wording**
- Every word a person reads is simple enough for a colleague whose first language is not English: no idioms
  ("on track", "rule out", "push back"), no phrasal verb where one plain verb works, no shortened sentences
  ("No Claude?"). The same holds for the questions Copilot asks. (58)
- Every question names its subject: never "it", "them" or "this" without the noun. Concrete words, the unit
  stated, one thing per question. Clear beats short. (34)
- No sample text inside an input box. A text question shows one visible "For example:" line. (25, 34)
- Examples are broad strategy topics, never shop-floor or technical ones. (26)
- Use "presentation", never "deck", in the app, the template and the prompts.
- Very few words per screen. Do not add a screen or a paragraph without the owner's say-so.

**Layout**
- A row of buttons never moves when a choice is tapped, and every row of choices is the same height. (35) The purpose is chosen in
  two rows, each of at most four choices; never offer more than four in one row. (72)
- Two cards never overlap and no line reaches outside its card, at any window size. (61)
- Every screen fits a real laptop browser window without scrolling, at all four sizes in "Window sizes" in
  `README.md`. (38)
- The app works snapped to half a screen: no sideways scroll at 960, 768 or 683 px wide. (42)
- Nothing a person types is lost, and keyboard order follows the screen. (41, 43)
- The page never fails silently, asks not to be translated, shows the keyboard what it shows the mouse, and tells
  a screen reader what a choice does. A new choice or button needs its `say()` line. (56)
- The route switch (Chat, PowerPoint, Cowork) is the owner's test tool. It stays hidden behind test mode. (37)

**Prompts**
- A tap in the app is a variant: it selects prompt text. A finer choice about the deliverable is a sub-variant: a
  scripted question inside the prompt, with a, b, c answers and "Not sure: you decide"; what each answer changes
  is a separate list in Step 3. Do not move a sub-variant into the app, and do not add an app question Copilot could ask. (47)
- Every prompt works on a weak and a strong model: it opens with "How this chat goes", scripts its Step 2 questions
  word for word with nothing to hide in them, and ends by repeating where to start. (48, 53)
- The short path asks nothing a novice cannot answer. The licence defaults to "Not sure", and every optional
  control lives on More options, behind a card that reads as optional. (49, 50, 60)
- Style lines shape how Copilot writes and never override the steps. (31)
- Every style choice changes the live example: a new choice needs a branch in `exampleReply()`. (44)
- The template is a design, not a source: Copilot must not treat its sample text as facts. (31)
- Copilot never offers a made-up number, name, date or main message as an a, b, c answer. (31)
- One question per message, one short line, with a, b, c answers and a way out ("Not sure: you decide"). (29, 47)
- One point per slide; a headline of at most 10 words; never more words than the sample holds. (28, 31) The
  one-page summary is the one exception: one slide holds the whole story. (71)
- Layout names in the prompts match the template exactly. (32)
- The template step stays marked "Required." until the template is downloaded, and the prompt asks for a
  missing template. (62)
- The last screen says and shows where the file and the prompt go: the step titles name the Copilot chat, and the
  numbers in the drawing are the numbers of the steps. Change one, change the other. (63)
- Every line of "Your prompt tells Copilot" is true of the prompt it stands for. When a prompt changes, check
  `tells()` in `src/app.html` and the `proof` list in `tools/test.py`. (64)
- Each variant has its own template with the slides of its story already in it; the prompt names the same slides.
  Both come from `src/variants.json`. Whatever a strong model can settle ahead of time goes into the template,
  not into the prompt. (66)
- Keep the longest Basic or Not sure prompt under 8,000 characters. (README, "easy to get wrong")

**Honesty**
- Say what you tested and what you did not. Never claim the prompts work in Copilot: nobody has run them yet.
- Facts about Copilot (model names, limits, labels) are unconfirmed until the owner checks them on his work PC.

## What "done" means

- `VERSION` raised, app built, `tools/test.py` all PASS (or the owner told exactly what was not tested).
- `docs/ROADMAP.md` updated; `docs/DECISIONS.md` updated if behaviour or wording rules changed.
- A snapshot exists from before the change.
- The owner has a short, plain summary of what changed.
