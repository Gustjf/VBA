# Executive MBO Management System - Writing standard

The rules for every word on screen: labels, buttons, hover help, messages, dialogs, the read-only copy.
Set 27 Nov 2026 (decision 89). Owner: Gust Faragallah. It replaces the short list of writing rules in decisions 37 and 69, and keeps what they said.

## 1. What this is based on

| Source | What is taken from it |
|---|---|
| Microsoft Writing Style Guide and the Windows app "Writing style" guidance (the standard for text in Windows software; Doosan Bobcat works in Microsoft tools) | Sentence-style capitals. A period on a full sentence, none on a button or a label. A message says what happened, what it means, and what to do next. A message never blames the reader. A button names its action. |
| ASD-STE100 Simplified Technical English (the controlled English used for technical instructions read by people with English as a second language) | Short sentences: an instruction has at most 20 words, a description at most 25. One instruction or one fact in a sentence. Active voice. One word for one thing, always the same word. No idioms. |
| IEC/IEEE 82079-1 (information for use) | Write for the reader's task. Say who acts and on what. The same thing is always said the same way. |

Readers: three admins (Aaron, Lexi, Gust), a director and a vice president who see the prototype once, and colleagues in Korea. Many read English as a second language. Text is read while working, not studied.

**One planned difference from the Microsoft guide.** Microsoft addresses the reader as "you". This system does not (Gust, 27 Nov 2026). The screens are shown to executives and to HQ, and "you" is unclear when one admin edits, a second admin looks, and an executive reads over a shoulder. Section 3 says what to write instead.

## 2. The rules

1. **Short and plain.** Common words. An instruction has at most 20 words, a description at most 25. One idea in a sentence. No semicolons. No brackets inside a sentence where a second sentence works.
2. **No idioms and no two-word verbs with a hidden meaning.** Not "go back to a version" but "restore a version". Not "look after" but "maintain". Not "right away" but "immediately". Not "by hand" but "manually". Not "the file HQ already knows" but "the file in the HQ layout". Not "start empty" but "are not copied". Not "one at a time" but "while one admin edits, the other two read". Not "shows once every MBO is scored" but "shows when every MBO is scored" ("once" is used only for "one time").
3. **Active voice, with the actor named, when a person acts.** "An admin moves the year to the next phase." Passive voice is right in two cases: the app acts and the actor does not matter ("A version is saved automatically"), and a message about a problem ("The file could not be read").
4. **One word for one thing.** Use the words in section 5 and no others for the same thing. The verb on a button is the verb in its dialog, its message and its change-log line.
5. **State facts and conditions. No permission language on screen.** Never "allowed", "cannot", "must", "refused", "only [someone] can". Say when a thing is available: "The year can be locked when every sheet adds up to 100%." The word "only" is fine when it limits a thing and not a person: "This sheet only", "Only the objective is needed."
6. **Exact.** Say which sheet, which MBO, which number. "MBO 03 target changed from 300 to 320." Not "The value was updated."
7. **US spelling.** color, gray. Dates "Nov 25, 2026", short "Nov 25". Times "3:49 PM". A percent sign follows the number with no space.
8. **Sentence-style capitals.** Only the first word and proper names: "Master list", "Save version", "Lock the year". Phase names are proper names: Draft, Locked, Scoring, Closed. Small labels in capitals are a style of the screen, not of the text.
9. **Periods.** A full sentence ends with a period, also in hover help and messages. A button, a label, a column heading, a tag and a dialog title have none. A dialog title that asks ends with a question mark. The hover text of a button that shows only a picture is its label ("Next sheet", "Delete this sheet") and has no period.

## 3. Who: no "you"

No "you", "your", "me", "my" or "we" on screen. Use one of these three forms.

| Case | Form | Example |
|---|---|---|
| The reader does something | An instruction: start with the verb | "Click a number to change it." "Type the name of the executive first." |
| Something is possible | Name the thing and its condition | "The year can be locked when every sheet adds up to 100%." "Any saved version can be compared or restored." |
| A person acts or decides | Name the person or the role | "An admin moves the year." "Lexi is editing." "Agreed with the executive." |

The roles and their names:

- **An admin**: Aaron, Lexi or Gust. Use the name when the screen knows it ("Editing as Aaron"), else "an admin".
- **The executive**: the person an MBO sheet belongs to. Never "user", "employee" or "owner".
- **The President**: the President, North America.
- **HQ**: the Korean headquarters. "HQ Excel" is the workbook HQ receives.
- **The app**: this program, when it must be named. "The full app" is Release 1. "This prototype" is this file.

## 4. Patterns

**Button.** A verb and its object: "Download the workbook", "Save version", "Add an MBO". The button that does the thing repeats the dialog title's verb: title "Lock 2027", button "Lock 2027". The other button says what it keeps: "Not yet", "Cancel", "Keep the changes". Never "OK", "Yes", "No".

**Dialog.** The title names the action and its object, as a question when the action removes or replaces something: "Delete Jim Flynn?". Never "Are you sure?". A dialog that only informs has a title that names its subject ("Admins", "The year moves through four phases"). The first sentence under it says what happens. A list of facts follows where it helps. Say what is kept: "The MBOs stay in the master list."

**Message after a change.** What changed, with the old and the new value when they are short. Then what else changed because of it. "MBO 03 target changed from 300 to 320. Changed once. Updated on 4 sheets."

**Message about a problem.** Three parts, in this order: what happened, what state the data is in, what to do. "That is not a number. Nothing was changed. Use digits, for example 1,200 or 12.5." Do not say "error", "invalid", "failed" or "illegal". Do not say who made the mistake. When the first sentence states the rule ("A weight is a number from 0 to 100."), that sentence is also the next step, and "Nothing was changed." ends the message. When the data is replaced or lost by an action, the dialog says so before the action and says how to keep it.

**Hover help on a heading.** One sentence that says what the number is. A second sentence only for a rule: "How much this MBO counts in the sheet. The weights of one sheet add up to 100%."

**Hover help on a button.** What the button does, as an instruction or a plain fact, with a period. Not a repeat of the label.

**Empty place.** What is missing and, when there is one, the next step: "This sheet has no MBOs yet. Use "Add an MBO"."

**A thing that is not available now.** Say when it is: "Available when this sheet adds up to 100%."

## 5. Words

| Write | Do not write | Meaning |
|---|---|---|
| MBO, "MBO 03"; plural MBOs | goal, objective (for the whole item), KPI (for the whole item), MBOS | One objective an executive must meet. The plural has a small s, also inside a label in capitals: "CASCADED MBOs", never "MBOS". The same for VPs |
| CEO Strategic Objective, "CEO Strategic Objective A" | CEO MBO, CEO goal, theme, pillar | An objective of the Doosan Bobcat CEO, the top of the cascade. It is not an MBO: an MBO belongs to an executive |
| key strategic initiative | sub-objective, program, workstream | A part of a CEO Strategic Objective. A CEO Strategic Objective may or may not be broken down into initiatives. Where there is none, the place stays empty and the MBO comes straight from the objective. Never write "No initiative" |
| the MBOs of an executive, "Jim Flynn's MBOs"; counted as people: "16 executives", "used by 4 executives" | sheet, MBO sheet, form, scorecard, plan | One executive's set of MBOs with their weights. People are counted, not paper. Write the name where it is known. The total is "the total" or "the MBOs add up to 100%" |
| a second set of MBOs | additional sheet, second form | The rare case of one executive with two sets. While one exists, numbers are given in "sets of MBOs", so a count is never wrong |
| add an executive / delete an executive | create a sheet, new sheet, remove a person | Add puts an executive in the list, with the cascaded MBOs that were selected for that executive (none is selected at first). Delete takes the executive and the MBO lines out of the year; the MBOs stay in the master list |
| master list | library, catalog, pool | The one list of every MBO |
| weight | weighting, share, percent | How much an MBO counts on a sheet |
| standard weight | default weight, regional weight | The weight a sheet uses unless it has its own |
| adjusted weight | flagged weight, flag, exception, override, deviation, reminder | A weight set for one executive that is different from the standard weight. It is intended and fairly common, so it is never worded or colored as a problem: no "flag", no "reminder", no "check again", no amber |
| adds up to 100% | totals, sums to, equals, balances | The rule for the MBOs of one executive |
| is different from | differs from, deviates, mismatch | |
| Who has each MBO; a place (in that grid) | matrix, assignment grid, cell, slot | The grid of executives against MBOs on the Cascade map page. A place is where one executive meets one MBO: it holds the weight, or is empty. "15 of 16" says how many have an MBO |
| N columns not shown; not shown at this window size | hidden columns, collapsed, truncated | What a table says when it leaves out columns for lack of room. It names them |
| used by (4 executives); select the executives (of an MBO) | used on, carried by, assigned to, linked to, cascade to | Who has an MBO. It is chosen for each MBO: a cascaded MBO does not go to every executive |
| cascaded / shared / individual | corporate, common, personal | The three levels, as in the HQ template |
| threshold / target / cap | minimum, goal, maximum, stretch, "follows the target" | The results that score 90 / 100 / 120. Each is a number or a few words for the result ("3 sites doing X"), typed. No rule makes one from another, so no text says that one follows another |
| locked | frozen, sealed, closed (for a phase other than Closed) | Targets and weights that no longer change |
| MBO line | row, entry, item | One MBO of one executive, with its weight |
| year, "Year 2028" | cycle, period, season | The MBO year |
| closed record | archive, read-only record | The year in the Closed phase |
| reads, for reading only; the switch "Editing" / "Reading only"; "Turn editing on", "Switch to reading only" | looking only, look only, view-only, view mode, read-only mode, watch, lock (for this switch) | An admin who sees the data while another admin edits. Also the state an admin switches on for a reader who only looks: everything can be read, nothing can be changed. A dialog asks before it goes on and before it goes off (decision 132). "Read-only copy" stays the name of the page with no program in it |
| Clean view / Grid view | Presentation, Data, presentation mode, data mode, compact | The two looks of the same pages. Clean view is calm, with more space. Grid view has a line around every cell, as in Excel, with bigger numbers and full text (decision 132) |
| Draft, Locked, Scoring, Closed | stage, step, status | The four phases of the year |
| version, save a version | snapshot, backup, checkpoint | A named copy of everything |
| restore (a version) | go back to, roll back, revert, load | |
| change log | audit trail, history log, journal | The list of every change |
| undo | revert, take back | Take back the last change |
| agreed with the executive, mark as agreed | approved, signed off, confirmed, accepted | The executive agrees with the sheet |
| private review | hidden score, Aaron's score | Never shown to an executive |
| self-review; the form (of an executive); the link of the form; the reply; accept (the answers) | survey, questionnaire, feedback form, submission, import, approve | Each executive has a form of their own in Microsoft Forms, with a result and a comment for each MBO. The app "makes" nothing in Forms: an admin makes the form from the Word file ("Quick import") and "connects" it by its link. Replies are "added" from the "results workbook". Buttons of Microsoft Forms are named as Forms names them, in bold in the guide ("Quick import", "Style", "Collect responses"). The result and the comment are "the words of" the executive, never scores. A later answer "replaces" words that are there; an executive with an email sent and no reply has "no reply yet" |
| self-evaluation, President final | self score, final score | The other two score sets. All three are for one executive, also on a shared MBO: "MBO 11 President final score of Jim Flynn changed." |
| meeting view | presentation mode | One sheet, large, nothing private |
| read-only copy | failsafe, static copy, HTML export | The page with no program in it |
| data file | backup file, database, JSON | The one file that holds everything |
| HQ Excel, workbook | spreadsheet, export file, XLSX | The file for HQ |
| export (the HQ workbook) / download (the read-only copy, the data file) | save as, send, generate, output | Export is the word for the HQ workbook on every button, message, change-log line and in the file's own stamp. The other two files are downloaded |
| delete (a sheet, an MBO from the master list) / remove (an MBO from a sheet) | erase, drop, discard | Delete ends the thing. Remove takes it off one sheet |
| create (a sheet, an MBO in the master list) / add (an MBO to a sheet) | make, insert, new (as a verb) | Also when MBOs are pasted from Excel: they are created in the master list |
| click, type, press (a key), select (from a list) | hit, enter (as a verb for typing), tap, choose, pick | |
| immediately | right away, instantly, at once | |
| manually | by hand | |
| shows | displays, presents, renders | |

## 6. Check before a text goes in

- Does any sentence say "you", "your", "my", "we"? Rewrite with section 3.
- Is every sentence under 20 words (instruction) or 25 (description)?
- Does a message about a problem have its three parts?
- Is every word for a thing the word in section 5?
- Could a reader translate each sentence word by word and get the same meaning? If not, an idiom is in it.
- Does every button start with a verb, and does every full sentence end with a period?
