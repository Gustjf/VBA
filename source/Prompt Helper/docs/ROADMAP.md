# Prompt Helper - Roadmap

**Updated 29 Nov 2026.** Current version: **V0.99998 (test build)**. Next: **Gust tests the three Premium routes** and takes three screenshots (`docs/demo-run-sheet.md`), then V1.0 keeps the winner and swaps the screenshots in.

**Target:** a 15-minute demo at a 12-person team meeting in December 2026. Afterwards two teams each build a presentation or a work instruction.

## What this is
One HTML file (`Doosan-Bobcat-Prompt-Helper.html`) that a non-technical colleague opens with a double-click.
It gets them from zero to a working Copilot prompt, with Doosan Bobcat branding and their own files
attached, in **under 5 minutes**.
Screens: 1 Job > 2 Details > 3 Prompt (the Copilot setup steps sit on screen 3). "More options" is a side door from Details.
It also hands out a house-style PowerPoint template made for the chosen purpose and length (decision 66; all are built into the HTML).
The design decisions are in `docs/DECISIONS.md` (1 to 13 from 20 Nov 2026, 14 to 46 from 26 Nov 2026, 47 to 62 from 28 Nov 2026, 63 onwards from 29 Nov 2026).

## How it is built
See `README.md` (layout, parts of the app, commands) and `AGENTS.md` (rules and working steps). In short:
- Edit `src/app.html`. Never edit `Doosan-Bobcat-Prompt-Helper.html` by hand.
- `python tools/backup.py "note"` before a change; `python tools/build.py` after; then `python tools/test.py`.
- The version is the one line in the `VERSION` file.

## Ground rules (every phase)
- **Keep it simple.** One file, works offline, no install, no sign-in, nothing sent anywhere.
- **Minimal reading.** A screen shows a picture and about 25 words at most. Extra detail goes behind a "More" link.
- **Real screenshots, not drawings** (from Phase 3 on).
- **At most 5 questions per job.** Copilot asks the rest: by default 2 or 3 scripted questions, each with "you decide".
- **Grill Gust before every change.** No file is edited until he says "go".
- **Versions** are shown beside the name in the top bar. Until the owner has tested in real Copilot, every change adds
  one step at the last digit (V0.99992 > V0.99993). V1.0 is the first tested release; after it a fix adds a hundredth
  and a feature adds a tenth (decisions 45, 57 and 67).
- **Saving.** The file people share is always `Doosan-Bobcat-Prompt-Helper.html` in this folder. Each version
  is also copied to `releases/Prompt Helper - V#.#.html`.
- **Branding** (Gust SWI Template v8, from the swi-deck-builder skill):
  - Doosan blue `#005EB8` for headers; light blue `#EAF2FB` for bands.
  - Peach `#FCE4D6` for warnings; yellow `#FFFFCC` for fields to fill in.
  - Amber `#C98A1B` for work in progress and FLAG marks; orange `#C55A11` only for an SWI's critical task.
  - The Doosan logo, then the Bobcat logo, never changed.

## Done
- [x] **V0.1 mockup** (20 Nov 2026): a 5-screen wizard and 7 jobs (SWI, Boardroom Deck, Email understand,
      Email reply, Meeting to actions, Excel helper, Explain a document). Every job builds a working prompt
      and has a sample preview. Also: a Free / Premium / Not sure choice, logos built in, and Copy and .txt
      download buttons. Checked by an automated click-through; **not yet opened by Gust in a browser**.
- [x] **V0.2 test build** (26 Nov 2026): full redesign; three jobs (Presentation, Work Instruction, Pressure-Test My
      Plan); a real PowerPoint template in the house style, downloaded from the page; Premium prompts that find the
      facts in the person's own emails, meetings and files; Basic prompts as a best effort; Fast draft or Full
      interview; a temporary "Where will you run it?" switch (Chat, PowerPoint, Cowork). Checked by an automated
      click-through of every combination. **The prompts have not been run in real Copilot.**

- [x] **V0.3 power user** (26 Nov 2026): a "Power user" button in the top bar opens a page where people set how Copilot
      answers them (name, role, how direct, how long, what shape, what level, how much pushback, how replies end), with
      a live example reply that changes with each tap. The choices are saved on the PC and added to every prompt as
      "How to work with me". This also covers the name and role part of "Phase 1 - My details". Checked by an automated
      click-through; **not run in real Copilot.**

- [x] **V0.4 style in the setup** (26 Nov 2026): the Power user page became step 2 of 5, "Your style", so everyone
      passes it once (it is optional and remembered). The "lines added to every prompt" box and all sample text inside
      input boxes were removed because they confused people. Every example now uses broad commercial and business
      strategy wording instead of shop-floor wording. Checked by an automated click-through; **not run in real Copilot.**

- [x] **V0.5 general prompts and a new template** (26 Nov 2026): the template was rebuilt as a general, modern set of
      11 sample slides (cover, section break, statement, three points, big numbers, compare options, steps, picture and
      points, next steps, annotated picture, critical task). The prompts were rewritten around it: a story per kind
      (recommendation, update, explainer, plan), strict word limits, a banned-word list, and an interview that asks one
      short question per message with a, b, c answers (about 5 for Quick, about 10 for Thorough).
      Checked by an automated click-through; **not run in real Copilot.**

- [x] **V0.6 review fixes** (26 Nov 2026): an independent review (Opus) found 12 major issues; all were fixed.
      Template: every slide pattern is now a real named layout with fill-in placeholders, sample numbers are obvious
      placeholders, a wider cover. Prompts: style choices can no longer override the steps; template text is never
      treated as facts; a, b, c answers are never invented; word limits follow the samples; blank answers are handled;
      Basic falls back to text instead of an unbranded file; "Findings from analysis" replaces "An explainer"; Work
      Instruction became "Step-by-Step Guide". UI: "Your style" fits one screen, the job screen fits a laptop, the
      prompt screen shows tags and ticks off steps as you go. Checked by an automated click-through and by building a
      deck from the layouts with a script; **not run in real Copilot.**

- [x] **V0.7 desktop Copilot, model names, simulated screenshots** (26 Nov 2026): the steps say "Open Microsoft
      Copilot on your desktop" (no web address). Premium is told to choose Claude Opus, else GPT-6.1 Sol, else Think
      deeper. Three simulated screenshots, each with a small caption saying which real one to take: the label under
      your name (step 1, behind "Not sure?"), the model picker, and the + button with a file attached (last screen).
      **The GPT name comes from web research, not from the work PC.**

- [x] **V0.8 visual polish** (26 Nov 2026): a progress line under the top bar; screens slide in the direction you
      move; choice controls with a sliding thumb; Copilot tiles that show the label to look for; refined buttons,
      inputs, cards and shadows; a "Start" pill on each job; a Copilot avatar and live dot on the example; a soft dot
      grid behind the page; a tab icon. No wording or prompt changes.

- [x] **V0.9 second polish pass** (26 Nov 2026): the page scales up on a 1080p screen or projector; Enter moves to
      the next step, with a small hint by the button; the first question is ready to type in; a tick appears in each
      field as it is filled; a product mark by the name; a faint icon in each Copilot tile.

- [x] **V0.95 third polish pass** (26 Nov 2026): every dropdown became a one-tap row of choices with the sliding
      thumb (kind, length, audience, pictures, toughness); headings and cards rise in one after another; a soft blue
      highlight follows the cursor on tiles and job cards; the live example shows three "thinking" dots before each new
      reply; the slide thumbnails drift slowly. Numbered 0.95 so that V1.0 stays the tested release.

- [x] **V0.96 fixes from a screen-by-screen look** (26 Nov 2026): the live example moved to the left of "Your
      style" so it leads; the run steps tick off in order (copying also ticks the steps before it); the "Not sure?"
      panel lines up with the tiles; the faint icons behind the tile labels were removed as clutter.

- [x] **V0.97 clearer question** (26 Nov 2026): "What do you want from them?" was hard to understand. It is now
      "What should they do after seeing it?" (Presentation) and "What should they approve?" (Pressure-Test). "How long do you
      have?" is now "How long will you present for?", with "Not presenting" as the last choice.

- [x] **V0.98 every question rewritten** (26 Nov 2026): after research into low-effort question design, every
      question names its subject (no "it" or "them"), states the unit, and shows a visible "For example:" line or a
      line saying what the chosen option does. The style choices are full questions with the effect of each choice
      beside them. Name and job title moved above the live example. The questions Copilot asks follow the same rules.

- [x] **V0.99 wording pass** (26 Nov 2026): every string in the interface, the template and the prompts was read
      and tightened. Fixed: a style choice that claimed "I am new to this topic"; a picture option that contradicted
      the prompt; speaker notes that said "what I say" for a presentation nobody presents; missing item counts for the
      fixed layouts; no placeholder warning in the PowerPoint route; a table instruction that pointed at the wrong
      thing; "deck" and "presentation" mixed (now always "presentation"); vague "it" and "they" in the prompts.

- [x] **V0.991 steady choice rows** (26 Nov 2026): the line beside a question could wrap under it and push the row
      of buttons down. That line now always stays on the question's line, so no row moves when you tap; every row of
      choices in the app is the same height; the lines were shortened to fit. Checked by tapping every option on
      every screen at three window sizes and comparing positions.

- [x] **Project reorganised for AIs without git** (26 Nov 2026, no change to the app, still V0.991): files moved into
      `src/`, `tools/`, `template/`, `docs/` and `releases/`; `README.md` and `AGENTS.md` added at the top;
      `tools/backup.py` (snapshots and restore), `tools/make_zip.py`, `tools/test.py` and `tools/make_thumbs.py` added;
      the version now lives in `VERSION`. The rebuilt app is byte-identical to the one before the move.

- [x] **V0.992 usability pass** (26 Nov 2026): compact layouts so every screen fits a real laptop browser window
      (it was measured at 900 px before, which no laptop offers); the route switch hidden behind test mode (three
      clicks on the version number); illustration captions that no longer talk to the owner; copying that cannot
      fail silently; a warning on a too-long Basic prompt; choices announced to screen readers; prompts trimmed so
      the longest Basic prompt is 7,731 characters. Windows `.bat` launchers for the tools (not yet tried on Windows).

- [x] **V0.993 fixes from two independent reviews** (26 Nov 2026). A first-time-user walkthrough and a cold
      hand-over test each reported faults; every one was reproduced before it was fixed.
      App: a double-click no longer skips a screen or wipes answers; a reload resumes; each job keeps its answers; the
      browser's Back works; "Change" style returns to Details; the app works snapped to half a screen; keyboard order
      follows the screen and arrow keys move within a row; every style choice changes the live example; the last step
      says what Copilot will do; answers are limited to 100 characters; several wording errors.
      Tools: restore can no longer leave the project half-deleted; same-second snapshots no longer overwrite; the
      build checks VERSION and runs on Python 3.8; the test gained checks 0, 6, 7 and 8, lints every style line and
      measures the true longest Basic prompt (7,870 of 8,000). Docs: decisions put in order, counts and versions
      corrected, the version rule made usable.

- [x] **V0.994 lingering issues** (26 Nov 2026): every screen now fits all four real window sizes with no scrolling
      ("Your style" used to scroll on the two smallest); the longest possible Basic prompt is 7,709 characters (was
      7,870); a prompt can no longer be built with a choice missing; "Reset to normal" moved to the bottom bar, where
      a long example cannot cover it; "Not sure?" scrolls into view; the run sheet says "presentation" throughout;
      `tools/screens.py` saves a picture of every screen. Still open: the Windows launchers are untried, and nothing
      has been run in real Copilot.

- [x] **V0.995 for a complete novice, and for weak and strong models alike** (28 Nov 2026). Asked for by Gust: something a
      person new to AI, or wary of it, can use without frustration and with minimal reading, that an intermediate user
      still finds useful.
      App: three screens (Job > Details > Prompt) in place of five. The licence screen is now one row on Details
      with "Not sure" as the default; the style page is "More options", a side door that also holds the question
      count (About 3, or Up to 10). The last screen says how to answer Copilot ("a letter, or you decide").
      Prompts: every app choice is a variant that selects prompt text; the sub-variants of the deliverable are
      scripted questions inside the prompt, with a, b, c answers, "Not sure: you decide", and what each answer
      changes. Each prompt opens with "How this chat goes" and ends by repeating where to start, so a weak model
      follows the same path as a strong one. A third licence variant, "Not sure", works on Basic and Premium. The
      Pressure-Test now asks two questions before it reviews. A guide's prompt names only the five layouts a guide uses.
      Tested: all checks pass; 236 prompt variants; the longest possible Basic or Not sure prompt is 7,921 of 8,000
      characters; every screen fits the four window sizes. On More options, a long live example (for instance Table
      with Detailed) still scrolls, as before (fixed in V0.997). **Nothing has been run in real Copilot**: whether a weak model copies
      the questions word for word is the first thing to check
      (`docs/demo-run-sheet.md`, "the two checks that are new in V0.995").

- [x] **V0.996 the Microsoft Copilot icon** (28 Nov 2026): the official Copilot icon, downloaded from Microsoft's own
      site and used unchanged, appears where the app points at Copilot: the "Open Copilot" step, the "Which Copilot
      do you have?" row, the live example's avatar, and a line at the foot of the first screen ("Made for Microsoft
      Copilot. Not a Microsoft product."; shortened in V0.997). The top bar keeps only the Doosan and Bobcat logos. All checks pass and
      every screen still fits. `tools/make_screenshots_pdf.py` writes a screenshots-only PDF to the repo's
      `output/Prompt Helper/`.

- [x] **V0.997 shoring up** (28 Nov 2026). Asked for by Gust: remove "Not a Microsoft product" and strengthen what was weak.
      - The first screen's line now reads "Made for Microsoft Copilot".
      - Prompts: the scripted questions no longer carry hidden text. What each answer changes moved to a list in
        Step 3 ("1a: ..."), so a weak model can copy the questions word for word (decision 53).
      - More options: a long live example scrolls inside its bubble; the screen never scrolls, whatever is chosen.
      - Last screen: "Not sure" names both Claude Opus and Think deeper; the default path ends "Stuck? Type continue."
      - The avatar on the live example shows the Copilot icon on white.
      - Test: checks that no prompt contains "->", that the six "what changes" lines sit in Step 3, that the Copilot
        icon is the real file, and that More options fits with the longest example.
      Tested: all checks pass; 236 prompt variants; longest Basic or Not sure prompt 7,916 of 8,000 characters.
      **Still not run in real Copilot.**

- [x] **V0.998 file-type icons** (28 Nov 2026): on the Details screen, "Have these ready" shows Microsoft's own
      file-type icons beside each line that names files: Word, PDF, PowerPoint and Excel for notes and reports, a
      picture for screenshots, Word, PowerPoint and email for a plan, Excel for the numbers. Three lines were
      shortened so that none wraps beside its icons. All checks pass; every screen still fits.

- [x] **V0.999 ideas from the Executive MBO Management System's interface** (28 Nov 2026). Asked for by Gust: look at
      that project's UI only, change nothing in it, and take what shores up weak spots here. Six things were taken:
      - A script error now shows a red bar ("Something went wrong on this page. Your answers are kept. Click
        Reload.") with Reload and Start again. Before, the page would go blank or freeze with no word.
      - The page asks the browser not to translate it (a browser set to Korean or another language would rewrite
        the questions, and the translation would come and go with every tap).
      - A line for a browser with scripts switched off, in place of an empty page.
      - A job card shows the same look when the keyboard is on it as under the mouse.
      - A screen reader hears what a choice does and that the prompt was copied or the template downloaded.
      - The browser tab and the step bar say which screen is open.
      Not taken, because it has no use here: tooltips, the size chooser, print rules, Data mode, undo messages.
      Test: new check 9 covers all of the above and reads every word on 36 screens for retired or broken words.
      All checks pass; every screen still fits. **Still not run in real Copilot.**

- [x] **V0.9991 Copilot icon beside the name** (28 Nov 2026): the Microsoft Copilot icon replaces the generic blue
      mark beside "Prompt Helper" in the top bar (decision 57). All checks pass.

- [x] **V0.9992 simple wording and three prompt fixes** (28 Nov 2026). Asked for by Gust: shore up the prompts and
      questions, and make every word easy for colleagues whose first language is not English.
      - Wording: every label, question, hint, step and Copilot question was read for idioms, phrasal verbs and
        shortened sentences, and rewritten in plain words (decision 58 lists examples). The third job is now
        "Test My Plan". The last screen says what a prompt is.
      - Prompts: Copilot is told to write in short sentences and simple words; a blank answer in the app is now
        asked for before Question 1; two answers of the recommendation questions no longer contradict each other
        (decision 59).
      - Test: checks the blank-answer line both ways. 242 prompt variants; longest Basic or Not sure prompt 7,924
        of 8,000 characters. All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9993 More options as its own card** (28 Nov 2026). Asked for by Gust: "More options" looked attached to
      the list of documents; empower a power user without confusing a new user or making them feel obliged.
      - Details: a separate, quiet card (dashed, marked "Optional", button "Open"). After a change it turns light
        blue and lists the changes, with the button "Change" (decision 60).
      - Prompt screen: an "Options" button beside ".txt". More options opened there returns there, and the prompt
        is rebuilt, so settings can be tried without leaving the prompt.
      - A name or job title now shows in the list of changes as "About you" (before, it showed nothing).
      - The two small buttons over the prompt have a name for screen readers.
      - Test: the card's two states, and the way back to the Prompt screen by Done, Back, Escape and after a reload.
      All checks pass; every screen fits, including test mode with every option set. **Still not run in real Copilot.**

- [x] **V0.9994 cards that overlapped** (28 Nov 2026). Gust saw a glitched screenshot of More options: with "Up to
      10" chosen, the left card covered the first letters of the questions on the right. Cause and rule: decision
      61. The fault had been there since V0.995 (when the question count moved to the left card) and no check
      looked for it. A scan of every screen at fourteen window sizes then found the same fault on the Prompt
      screen at 901 to 1000 px wide (older still); both are fixed. The test now fails on any overlap.
      All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9995 the template step cannot be missed** (28 Nov 2026). Asked for by Gust. The step's sentence starts
      with a marked "Required." (a green "Done." after the download); "Download template" is blue; the ring moves
      to it once the prompt is copied; and the prompt tells Copilot to ask for the template if it is not attached
      (decision 62). Longest Basic or Not sure prompt: 7,978 of 8,000 characters, so there is almost no room left
      to add prompt text. All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9996 where the template and the prompt go** (29 Nov 2026). Asked for by Gust: say where to attach and
      where to paste, and show it in one clean picture.
      - The steps name the place ("Attach the template to the new Copilot chat", "Paste the prompt into the same
        Copilot chat"), and the template now comes before the prompt.
      - A drawing of the Copilot chat above the prompt: the plus button, the message box and Send, each under an
        arrow with the number of its step (decision 63).
      - The ring moves from button to button in the order of the steps; a later button no longer ticks the
        template step while the template is not downloaded.
      - Test: the step titles and their order, the numbers in the drawing, each arrow above its target (this found
        the Send button 8 px off its arrow, fixed), and the ring.
      All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9997 a prompt card that is worth reading** (29 Nov 2026). Gust: "the prompt" window gave little value.
      It now says in five plain lines what the prompt tells Copilot, chosen by job, licence and question count;
      the whole prompt is one click away, with its character count (decision 64). The chips are one line and the
      changed options are a count on the "Options" button. Test: each line is checked against the words of the
      prompt that prove it. All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9998 a template file that is easy to find** (29 Nov 2026). Asked for by Gust. The download is named
      "Prompt Helper Template - Doosan Bobcat - <year-month-day>.pptx" (decision 65). The longer name on the drawing cut off the
      message box and pushed a label into "Send"; the labels were shortened, and the test now fails on any cut-off
      or colliding label in the drawing. Longest Basic or Not sure
      prompt: 7,954 of 8,000 characters. All checks pass; every screen fits. **Still not run in real Copilot.**

- [x] **V0.9999 a template for each variant** (29 Nov 2026). Asked for by Gust: preload the work with a strong model
      before a weaker one touches it. 17 ready-made templates (16 presentations, 1 guide), each with its story's
      slides in order and an instruction in [square brackets] in every box and note; all packed into the one HTML
      file, which grew from 438 KB to 589 KB (decision 66). The prompts now tell Copilot to fill in the slides
      that are there. New: `src/variants.json`, `tools/make_variants.py`, `template/variants/`.
      Tested: check 10 writes all 17 templates out of the app, compares each with the built file, opens each with
      python-pptx, and compares the slides with those the prompt names. Three templates were rendered with
      LibreOffice and looked at. Longest Basic or Not sure prompt: 7,913 of 8,000 characters.
      **Not tested: PowerPoint and Copilot themselves.** Whether Copilot fills bracketed boxes better than it
      builds from layouts is the reason for this change and is still unproven.

- [x] **V0.99991 no all-blue slides, and a review of every template** (29 Nov 2026). Asked for by Gust. The Section
      slide is redesigned: white, with a blue bar at the left edge (decision 67). All 17 templates were rendered
      with LibreOffice and read slide by slide, and every instruction in them was listed and read. Six weak points
      were fixed (decision 67, a to f). Not changed: the cover's blue panel, about half the slide. Known and left:
      an empty picture box shows nothing outside PowerPoint's edit view, so a guide's picture slides look bare
      until the pictures are in. All checks pass. **Still not opened in PowerPoint or run in Copilot.**

- [x] **V0.99992 the look of the templates** (29 Nov 2026). Asked for by Gust: the visuals only. Every kind of slide
      was drawn large and looked at. Four things changed in the design (decision 68): a labelled frame where a
      picture goes, a line under every table row, "WHAT WE NEED" on the last slide's card, and a cleaner Section
      slide. All 17 templates and the general template were rebuilt. `tools/make_templates_pdf.py` writes a PDF of
      all of them. The job-card pictures were not redrawn: the slides they show look the same. All checks pass.
      **Drawn with LibreOffice; still not opened in PowerPoint.**

- [x] **V0.99993 a quieter look, and Big Numbers gone** (29 Nov 2026). Asked for by Gust: he did not like the Big
      Numbers slide, and chose from rendered options (decision 69). Every template has the "quiet report" look: no
      cards, thin lines, dark numbers. Big Numbers is replaced by a Scorecard table (plan, actual, against plan, last
      year, status), by a Statement that carries one number, or by Cost and Return. Three Points, Steps and Next Steps
      are redrawn; Steps and Next Steps are tables that take as many rows as the facts need. New: a Chart slide with
      a marked place for a chart pasted from Excel. Still 17 templates. Five errors in the documents were corrected
      (the count of checks, the size of the app, this file's top section, the time in the session prompt).
      Tested: all checks pass; check 10 now also reads every table row; longest Basic or Not sure prompt 7,870 of
      8,000 characters. All 17 templates were drawn with LibreOffice and three were read slide by slide.
      **Not tested: PowerPoint and Copilot themselves.** New and unproven: that Copilot fills a table, deletes an
      unused row and colors a status dot.

- [x] **V0.99994 three new stories** (29 Nov 2026). Asked for by Gust: templates for more of the team's work. New
      purposes Business case, Market view and Business review, each with its story, its two Copilot questions and
      four templates (decision 70). The purpose question has two rows: three choices that ask for a decision over
      four that report. A business review lists the numbers to have ready. 29 templates; the app is 739 KB.
      Tested: all checks pass; check 2 now reads the purposes and lengths from `src/variants.json` (362 prompt
      variants; before, it would have skipped a new purpose); longest Basic or Not sure prompt 7,921 of 8,000
      characters; every screen fits the four window sizes with the second row. Three new templates were read slide
      by slide. **Not tested: PowerPoint and Copilot themselves.**

- [x] **V0.99995 a one-page summary** (29 Nov 2026). Asked for by Gust: one page for a leader. "One page" is a fifth
      length, so each of the seven purposes has a one-page template: one slide, no cover, with the message as the
      headline, three blocks, a small table and one blue band (decision 71). The question reads "How long is your
      presentation?"; "Not presenting" is now "Read only", because five choices cut it off in a half-width window.
      36 templates; the app is 798 KB.
      Tested: all checks pass (432 prompt variants; the prompt card is checked for the one-page too); longest Basic
      or Not sure prompt 7,912 of 8,000 characters; every screen fits. Six one-page templates were drawn and read.
      **Not tested: PowerPoint and Copilot themselves.** Unproven: that Copilot keeps to one slide and fits its
      words into the blocks.

- [x] **V0.99996 the purpose in two small steps** (29 Nov 2026). Asked for by Gust: seven purposes in two rows were
      too much to compare. One question, two rows: first "Get a decision" or "Inform", then the three or four kinds
      that fit (decision 72). No prompt or template changed. Tested: all checks pass; every screen fits the four
      window sizes (a first try with a second heading scrolled by up to 17 px and was dropped); the test now checks
      that the first row changes the kinds on offer. **Not tested with a colleague**: whether two steps are in fact
      faster than one row of seven is for the first user test to show.

- [x] **V0.99997 the purpose rows are numbered** (29 Nov 2026). Asked for by Gust: make it clear that the first row
      comes before the second. A "1" and a "2" stand before the two rows, joined by a line (decision 73). All checks
      pass; every screen fits. **Not tested with a colleague.**

- [x] **V0.99998 a quieter mark for the order of the purpose rows** (29 Nov 2026). Gust: the numbers looked bad. The
      circles are gone; the second row is set in from the left and hangs under the first on a thin line (decision
      74). All checks pass; every screen fits. **Not tested with a colleague.**

## Next - Test the routes > V1.0
Gust runs `docs/demo-run-sheet.md` Part 1 on Premium. V1.0 then swaps in the three real screenshots and: keeps the best route and removes the switch; tunes the
prompts to what Copilot actually did; fixes the model-picker names and the Copilot address to what the work PC shows.
**Done when:** one route gives an on-template deck twice in a row.

*The phases below are the original plan of 20 Nov 2026, kept for the record. They predate most of the "Done" list:
they say "Free" for Basic, count 7 prompts where there are now 3 jobs, and name versions that have passed. Read
`docs/demo-run-sheet.md` for the screenshot names and the test that are current.*

## Phase 1 - My details (one-time setup) > V0.2
**Goal:** the person types the few facts Copilot cannot find on its own, once. From then on every prompt
includes them automatically.

Proposed fields. All are optional and one line each; the grilling will cut or change them:

| Field | Why the prompt needs it | Used in |
|---|---|---|
| Your name | Sign-off; "Drawn" in the title block | Email reply, SWI, Deck |
| Job title and team | Sets the level and the words the AI uses | All jobs |
| Site / plant | Copilot cannot know which plant you're at | SWI, Deck |
| Manager's name and title | "Prepared for"; escalations | Deck, Email reply |
| What you work on (one line) | Product line, area or line number, as context | All jobs |

The Copilot level (Free / Premium) is remembered as well, so screen 1 can be skipped next time.

Points to settle in the grilling:
- Where it goes: a new screen "My details" shown the first time only, then an "Edit my details" link in the header.
- How it is kept: on this PC only (browser storage), with a "Clear my details" button. Check whether Edge keeps it for
  a file opened from OneDrive. If not, the simplest fallback, and only if it is needed.
- Nothing sensitive: no employee ID, phone number or password.
- Premium Copilot can already see name and manager. Ask everyone anyway, so there is one form for all?

**Done when:** details typed once appear in all 7 prompts, are still there after closing and reopening the
file, and the setup takes under 1 minute.

## Phase 2 - Screenshot plan and request (no code)
**Goal:** decide which real pictures replace reading, and get them from Gust.
1. The AI goes through every screen and lists each screenshot needed, only where a picture saves reading
   (expect about 8 to 12).
2. The AI gives Gust a table: **File name | What to capture | Free or Premium | Used on screen**.
   Naming: two-digit number, tier, short name, lowercase, hyphens, `.png`.
   Example only (the real list replaces it): `01-free-open-copilot.png`, `02-free-label-basic.png`,
   `03-premium-label.png`, `04-premium-model-picker.png`, `05-new-chat.png`, `06-attach-button.png`,
   `07-paste-and-send.png`, `08-ai-asks-first-question.png`.
3. Gust takes them (Win + Shift + S) and saves them in **`Desktop/Dev/Prompt Helper/Screenshots`** with exactly those names.
   Capture rules:
   - Edge at 100% zoom, with the whole Copilot window showing.
   - Signed in with the Doosan work account.
   - No personal or confidential chats showing: start a new chat and close the chat history.
4. The Free screenshots need someone with Copilot Chat (Basic). The grilling names who.
5. The AI checks that every file is there, correctly named and readable. It lists anything missing or unusable
   (blurry, wrong screen, personal information showing).

**Done when:** every listed file is in `Screenshots` and has passed the check.

## Phase 3 - Screenshots in, words out > V0.3
- Build each screenshot into the HTML so it stays one file. Resize to about 1000 px wide and compress, keeping
  the file under 5 MB.
- Draw numbered blue markers on the pictures in the HTML, matching the step numbers. Crop in the HTML; never edit
  Gust's original files.
- Cut the text on every screen down to the ground rule and move the rest behind "More".
- Replace guessed button names (for example "Think deeper") with the real ones from the screenshots, and remove the
  "button names may differ" note.

**Done when:** every setup step has a picture, and each screen can be read in about 15 seconds.

## Phase 4 - Test with real people > bug fixes V0.3x
- Gust times 2 colleagues using it cold (one Free, one Premium, ideally not engineers). Goal: the prompt pasted into
  Copilot with files attached in under 5 minutes, without help.
- Note every place where they stop or ask; each becomes a fix.
- Run each of the 7 prompts once in real Copilot (Free and Premium). Check that the grilling works and that the
  SWI / Deck comes out branded.

**Done when:** both colleagues finish in under 5 minutes without help.

## Phase 5 - Share > V1.0
- Show Gary. Decide who gets it and how (Teams channel, SharePoint page or email).
- Remove the "Mockup" label and set the version to V1.0.

## Backburner (parked; the AI reminds Gust of these when planning a version or when nothing is in progress)
- **Root cause / 8D job card** (left out of V0.1 on 20 Nov 2026; offered and not picked for V0.2).
- **The four V0.1 jobs dropped in V0.2:** Email reply, Meeting to actions, Excel helper, Explain a document. "Email: Understand It" was judged too basic.
- **Numbered markers placed on real photos** by Copilot (V0.2 leaves picture boxes when it cannot place images).
- **Real example outputs in "See a sample"** in place of the drawn mini-sheets.

## Open questions (settle at the start of Phase 1)
- Confirm the version rule and the `releases` folder (see Ground rules).
- Who takes the Free-tier screenshots?
