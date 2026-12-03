# Code map - Executive MBO Management System prototype

Where each thing lives, so you can open the right 50 lines instead of the whole file.
Find a function with `grep -n "function NAME" src/*.js`. Section headings in the code look like `/* ---------- Overview ---------- */`.

## The shape

```
index.html   shell; build.js drops in app.css, the logos, then core.js, xlsx.js, failsafe.js, forms.js, app.js
core.js      window.MBO        data rules. Pure: no page access. Every change is a function here and writes the change log.
xlsx.js      window.MBOXlsx    build(state, onlyFormId?) -> { bytes, tabs, fileName, withScores }
failsafe.js  window.MBOFailsafe build(state, logos) -> { html, fileName, forms }
forms.js     window.MBOForms  questionsDoc(state, formId) -> { bytes, fileName, title, questions } (Word file for Forms "Quick import"); bundle(state, logoBytes) -> zip of all; guide(state); readWorkbook(bytes) -> promise of rows; linksCsv(state)
app.js       the page. Holds `S` (the data, a core state) and `ui` (what is open). render() redraws everything.
```

Rule of the split: a data rule goes in `core.js` with a test; `app.js` only draws and calls core.

## The data (`S`, made by `M.create()`, checked by `M.valid()`)

```
S = { schema, meta: { year, phase, phaseBy, phaseAt },
      goals: { G01: goal }, goalOrder: [ids],          an MBO on screen
      forms: { F01: form }, formOrder: [ids],          an MBO sheet on screen
      log: [entry], versions: [version], seq, vseq,    seq = last log id, vseq = last version number
      user, note, viewOnly }
goal = { id, no, level: cascaded|shared|individual, theme, initiative, title, successNow, successLong, kpi, prior, rationale,
         threshold, target, cap (each a number or a few words, typed; no rule between them; so are prior, fc10, fc11), fc10, fc11, myhr, milestonesNow, milestonesLong, scoreRationale,
         regionWeights: { PRES, NA },                   standard weight per group
         scores: {} }                                   empty: no score is kept on the MBO, every score is for one executive (decision 107)
form = { id, label, name, region: PRES|NA, position, kind, second, agreed: null | { who, t, sig }, agreedWas?: the same (what was agreed before a change took the mark away; `M.reagree` gives it back when `M.agreeSig` is the same again),
         items: [{ goalId, weight, self, review, final: { impact, mgmt } }],   this executive's own three scores for this MBO
         selfSent?: { t, who }, selfReply?: { t, who } }                       when the self-review file was downloaded, when a reply was accepted
       item.self may also hold result and comment: the executive's own words (text, read with M.selfText)
       weight null = "use the standard weight". Read a score with M.scoreOf(state, item, setId), never straight from goal.scores.
entry = { id, t, who, kind, where, field, old, now, goalId?, formId?, formIds? (the executives of one line "no longer marked as agreed"), forms?, priv?, note?, undid? (an undo: the ids of the lines it takes back) }
version = { id, name, who, t, auto, phase, note, data: snapshot }      snapshot = meta + goals + forms + both orders
```

## core.js by job

| Job | Functions |
|---|---|
| Numbers, dates | `parseNum` (text to number, strict), `parseValue` (a result: a number or a few words), `fmt`, `pct`, `fmtDate`, `fmtShort`, `fmtTime`, `fmtDateTime` |
| Names | `goalCode` ("MBO 03"), `goalLabel`, `phaseOf`, `regionOf` |
| Read | `weightOf`, `regionDefault`, `isFlagged`, `formTotal`, `formFlags`, `formMix`, `carriers`, `sortedGoals`, `readiness`, `scoreTotal`, `formScore`, `lastChange` |
| What may change now | `canEditField`, `canEditPlan`, `canEditScores`, `showsForecast` (phase rules; all false while `viewOnly`) |
| Change an MBO | `setGoalField`, `outOfOrder`, `addGoal`, `addGoals`, `parseGoalRows(text, state, cols)` (rows pasted from Excel; `cols` says what each column is, else a heading row or a guess; `PASTE_COLS`), `deleteGoal`, `setScore` |
| Agreed | `setAgreed`, `withdraw`, `agreeSig` (what was agreed: MBOs, weights, threshold, target, cap), `reagree` (called by `act` after every change), `agreedWith` (who loses the mark when a target changes) |
| Self-review through Microsoft Forms | `formsQuestions` (the questions of one executive; their first words are how a reply finds its MBO), `formsTitle`, `setFormLink` / `formLink` (`state.msForms.links`, a setting outside versions; a link goes when its executive goes, `pruneFormLinks` in `putData`), `formStale` (the MBOs changed after the form was made; the mark `q` is kept with the link), `formsReplies` (one results table -> the latest reply; whose it is by its MBOs, then by the name of the file; refuses the workbook of another executive), then `matchSelfReply`, `applySelfReply`, `setSelfText`, `selfText`, `selfAnswered`, `markSelfSent`, `selfRef` |
| Change a sheet | `setWeight`, `setRegionWeight`, `addGoalToForm`, `removeGoalFromForm`, `setCarriers` (which executives have an MBO, in one step), `addForm` (with `goals`: the cascaded MBOs that were ticked), `setFormDetails`, `deleteForm`, `setAgreed` |
| Versions and undo | `snapshot`, `saveVersion`, `restoreVersion` (no duplicate copies), `savedAs`, `undoTo(state, data, label, ids)`, `undone` (which lines an undo took back), `logCsv` (the change log as a table for Excel), `diff` |
| Phases | `canMoveTo`, `setPhase` (one step at a time, saves a version) |
| Safety | `valid` (is saved data or a data file usable), `SCHEMA` |
| Sample data | `PEOPLE`, `sampleGoal`, `create` |

Change functions return `null` when nothing changed or the phase does not let it, `{ error: 'sentence' }` when the value is refused, otherwise a result with `entries`.
`withdraw()` takes back "agreed" when a sheet or a target it has changes.

## app.js by screen

| You want to change | Look at |
|---|---|
| Top bar, phase track, Saved mark | `viewTop`, `savedMark`; the bar is measured at the end of `draw` and gives up its labels in two steps: `html.toptight1` ("Undo" and "Save version" are pictures, `.btn.shrink.first`), then `html.toptight` ("Export HQ Excel" too) |
| Side rail, list of sheets, View block | `viewRail`, `formsByRegion` |
| Overview tiles and table | `viewOverview` |
| One sheet: header, toolbar, table columns | `viewForm` (its `build(step)` decides which columns fit) |
| The MBO panel on the right | `viewPanel`; its parts fold with `sect(key, title, note, open0, kids)`, state in `ui.fold`, kept in the browser under `FOLD`. While scoring it holds the scores of the executive as fields (`.pscores`, `#ps-final-impact` and so on) |
| The mark and the sentence that name the columns a table leaves out | `left` in `viewForm`'s `build(step)`, `leftOut`; CSS `.leftout`, `.chip.quiet` |
| Master list | `viewMaster`, `newGoal`, `dlgPaste` |
| Cascade map, first tab: the map (one `<g class="row" data-goal>` per MBO, two weight cells each with "14 of 15" when not everyone has it, three layouts by room) and the table | `treeSvg`, `viewCascade`, `cascadeData`; CSS `.tree` |
| Cascade map, second tab "Who has each MBO": executives down, MBOs across, a click adds or removes | `viewWho`, `toggleCarrier`; CSS `.tbl.who`, `.whob` |
| History: versions, compare, change log | `historyVersions`, `historyLog` (marks undone lines, names the executives of a line), `downloadLogList` ("Download this list", `data-loglist`), `showChanges`, `clearLog` |
| Tools page | `viewTools` and the functions above it (`downloadReadOnly`, `downloadData`, `openData`, `startViewOnly`, `dlgNextYear`) |
| Any table | `grid(cols, rows, opts)`: one builder. A column is `{ w, h, cls, tip, grp, priv, cell(row, n), foot() }` |
| A cell you click to type in | `cell`, `cellBlur`, `cellKey` (Enter goes down, Tab goes right, Esc cancels; Enter after a run of Tab goes to the next row in the column where the run started, `ui.tabRun`) |
| What happens after an edit | `changeGoal`, `changeWeight`, `changeRegionWeight`, `changeScore`, `removeFromForm`, `toggleAgreed` |
| Undo | `act` (wrap every change in it; it also calls `M.reagree` and hands its sentence to the next message, `toastNote`), `undo`, `undoAction` |
| Dialogs | `openDialog({ eyebrow, title, lead, body, foot, wide, blue })`; `dlgLock`, `dlgScoring`, `dlgClose`, `dlgPhase`, `dlgSaveVersion`, `dlgRestore`, `dlgExport`, `dlgForms` (every executive in one list: Word file, link, state; `data-fmall` on Tools and `data-fmlist` on the Overview, `data-fmrow`, `data-fmrowdoc`), `lockedLink` (a connected link is shown locked; `data-fmlock`, the pencil `data-fmedit`, `data-fmoff` to disconnect), `dlgSelfReview` (the four-step guide with pictures, then the email; `copyRich`, `copyText`), `pickReplies` and `dlgReplies` (one or several results workbooks), `logoBytes`, `downloadLogo`, `downloadBundle`, `downloadLinks`, `formsMark` (the icon of Microsoft Forms, `FM_SVG`), `dlgAddGoal`, `dlgNewForm` (with the tick list of cascaded MBOs), `dlgCarriers` (the executives of an MBO), `dlgEditForm`, `dlgDeleteForm`, `dlgUser`, `dlgGuide`, `dlgReset` |
| Messages at the bottom | `toast(content, { warn, ms, actions, coach })`: it stays while the mouse rests on it; `coach` leaves with its page. `nameList(forms, is, are)` names up to three executives, `showOverview(filter)` is the action "show them" |
| Start screen and its drawings | `dlgGuide`, `ART` |
| The "2027 is locked" moment | `showSeal` |
| Meeting view | `startMeeting`, `endMeeting`; CSS `html.meeting` |
| Color legend bar | `legendBar` |
| Hover help on column headings | `TIPS` |
| Reading only (decision 132): the switch under "View", the two dialogs, the ribbon, the answer to a reader who tries to type | `reading()`, `setReading`, `dlgReading(on)`, `readingSays`; the switch is drawn in `viewRail` (`.vseg.vread`, `data-readon`, `data-readoff`), the ribbon in `band()` (`.band.reading`); the listeners for a click on a panel field and the second press of a double click are in `start()`; CSS `html.reading` |
| Size, Clean view / Grid view (`ui.view.mode` `show` / `data`), small-window classes | `applyView`, `mainW`, `barW` (the scrollbar's width, measured), `noRail`; CSS `html.mode-data`, `html.w1420 ... w1060`, `html.norail`, `html.slim`, `html.short` (a low window) |
| Debug mode (Ctrl+9) | `toggleDebug`, `debugBar`, `debugCheck`, `debugReport` |
| Redraw, focus and scroll keeping | `render`, `draw`, `scheduleRender`, `tick` |
| A table heading stuck to the top of the work area (square corners and a soft edge while stuck; `--stick` and the scroll padding measured from the band) | the `stick` part at the end of `draw`; CSS `.tbl.stuck` |
| Movement between two drawings | the `motion` part near the top: `mv` (mark an element), `motionAfter` (count, glide, add `new` / `chg`), `countTo`, `glide`, `flipBefore` / `flipAfter` (the sliding thumb), `ghostOf` / `leave` (the picture of a closed panel or dialog), `calm` (movement off) |
| Saving in the browser | `load`, `persist`, `KEY` |
| Costly work done once per change | `once(key, fn)` |

How movement works: `draw()` notes where each switch thumb is (`flipBefore`), rebuilds the page, then `motionAfter` compares every element marked with `mv(el, kind, key, value)` with the last drawing. Kinds: `pct` / `int` count from the old number, `w` (a width in percent) and `ring` glide, `mark` gets the class `new` (it was not there) or `chg` (its value is different) and `app.css` decides what that looks like. A switch that should slide its thumb carries `data-flip="name"` (and `data-flip-part="::after"` for the History tabs). `draw()` also adds the page classes `in` (staged arrival), `part` (History tab), `soft` (next sheet, Clean view / Grid view), and `viewRail`, `viewPanel` and `viewTop` add `arrive`, `swap`, `moved`, `undone`. One-drawing flags in `ui`: `animPage` (`true`, `'part'`, `'soft'`), `animPanel`, `animSoft`, `undone`, `holdTrack`.

`ui.view` holds `zoom`, `mode` and `reading`, kept in the browser under `VIEW` (`?fresh=1` starts with reading off). `ui` holds: `route` (`overview`, `form`+`formId`, `master`, `cascade`+`tab`, `history`+`tab`, `tools`), `panel` (`goalId`, `formId`), `edit` (key of the open cell), `meeting`, `viewOnly`, `debug`, `view` (`zoom`, `mode`), `fold` (which parts of the panel are folded), `whoLevel`, filters (`formFind`, `masterLevel`, `masterFind`, `logFind`, `logWho`, `logSheet`, `ovFilter`), compare (`cmpA`, `cmpB`).

## app.css

Motion: the timing tokens are in `:root` (`--ease` arriving, `--ease-exit` leaving, `--ease-move` moving, `--t-press`, `--t-fast`, `--t-out`, `--t-in`, `--step`); the rule is in the comment at the top of the file. Each movement sits next to the component it belongs to.

One file, in the order of the page: tokens (`:root`), top bar, buttons, hover help, side rail, work area and legend, page head, tiles, tables, cell editing, sheet header, MBO panel, cascade tree, debug bar, tools, history, dialogs, start cards, messages, lock moment, then `html.mode-data`, `html.meeting`, the small-window classes, reduced motion, print.
Colors are only the tokens at the top. To restyle, change tokens before rules.

## Hooks for the click-through checks

Buttons that tests click carry a `data-*` attribute; keep them when you rework a button:
`data-go` (the main button of any dialog), `data-nav="overview|master|cascade|history|tools"`, `data-guide`, `data-add`, `data-agree`, `data-meet`, `data-leave`, `data-undo`, `data-act="save|export"`, `data-newmbo`, `data-editmbo`, `data-delmbo`, `data-del`, `data-paste`, `data-restore`, `data-back`, `data-reset`, `data-ro`, `data-dl`, `data-viewonly`, `data-endview`, `data-nextyear`, `data-sheetlog`, `data-mbolog`, `data-logall`, `data-logexport`, `data-dbgreport`, `data-dbglog`, `data-dbgoff`, `data-closepanel`, `data-selfreview`, `data-srcopy`, `data-srlink`, `data-addreply` (with `#repliesfile`), `data-fmdoc`, `data-fmcolor`, `data-fmlogo`, `data-fmzip`, `data-fmlinks`, `data-fmopen`, `#fm-link`, `#replyfile`, `data-reply="F12"`, `#ps-self-result`, `#ps-self-comment`, `data-fold="used|fc|scores|mbo|miles|log"` (a heading of the panel that folds), `data-loglist` (the change log as a file), `data-pastecol="0"` (what a pasted column is), `data-addone` ("Add the reply" in the self-review dialog), `data-fk="prevex|nextex"` (previous and next executive), `data-who="F07|G06"` (a place in the grid), `data-tab="map|who"`, `data-carriers` (opens "Select the executives"), `data-tab`, `data-flip` (a switch whose thumb slides).
Editable cells: `data-ek="w|G01"` (weight), `g|G01|target` (an MBO field), `s|G01|review|impact` (a score), `rw|G06|NA` (standard weight). Panel fields: `#pf-target`, `#pf-weight`, `#pf-level`, and so on.

Address switches (for tests and for looking): `?fresh=1` start from the sample data, `?noguide=1`, `?still=1` (no movement at all), `?mode=data`, `?zoom=125`, `?reading=1` (reading only is on), `?debug=1`, `?forms=demo` (every executive has a made-up form link), `?t=<steps>`. Routes go after `#`: `#overview`, `#mbo/F03`, `#master`, `#cascade`, `#cascade/who`, `#history`, `#history/log`, `#tools`.

## Recipes

Add a field to an MBO: add it to `FIELDS` and to `PLAN_FIELDS` or `FORECAST_FIELDS` in `core.js`, to `addGoal` and `sampleGoal`, to `valid` if it is a number, raise `SCHEMA` and `KEY`; show it in `viewPanel` with `field('name', 'num'|'text'|'area')`; add the column in `xlsx.js` `columns()` only if the HQ template has it; add a test.

Add a column to the sheet table: push it in `viewForm`'s `build(step)`, decide at which step it is dropped, then look at 1366x768 at 125%, with and without the panel.

Add a dialog: write `dlgX()` with `openDialog`, give the main button `{ data: { go: '1' } }`, put the safe button first with `'data-first': true`, and add a flow to `tests/click-through.sh`.

Add a change the user can make: write the rule in `core.js` (log it, return `null` / `{ error }` / result), test it, then call it from `app.js` inside `act('label', function () { ... })` and show a `toast` with `undoAction()`.

Change the self-review form: the questions are made by `M.formsQuestions` and written into the Word file by `FM.questionsDoc`. A question must start with "Result for MBO nn" or "Comment on MBO nn": the results workbook has the questions as headings, and `M.formsReplies` finds the MBO by those words. The guide in the app (`dlgSelfReview`) and the guide as text (`FM.guide`) say the same four steps: change both. `?forms=demo` gives every executive a made-up link.

Change wording: search the exact sentence, change it in place, rebuild, and check the rules in `AI PROJECT CONTEXT.md` section 5.
