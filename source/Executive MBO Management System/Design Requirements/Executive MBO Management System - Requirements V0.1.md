# Doosan Bobcat Executive MBO Management System - Requirements V0.1

Date: 23 Nov 2026. Owner: Gust Faragallah. Sponsor: Aaron Redenius.
Sources: Gust's project notes (23 Nov 2026); "2026 MBO Template.xlsx" from Lexi Malecha (20 Nov 2026); decisions 1-19 in executive-mbo-management-system-grill-notes.md.

Words (updated 27 Nov 2026, decisions 66, 94 and 95). This document keeps the words it was written with. On screen they read as follows:

| In this document | On screen | Meaning |
|---|---|---|
| goal | MBO ("MBO 03"; plural MBOs, small s) | One objective an executive must meet |
| form | the MBOs of an executive ("Jim Flynn's MBOs"). Counted as people: "16 executives" | One executive's set of MBOs, with a weight each. A second form of the same executive is "a second set of MBOs" |
| CEO theme, CEO MBO | CEO Strategic Objective | An objective of the Doosan Bobcat CEO, the top of the cascade. It is not an MBO |
| key strategic initiative | key strategic initiative | An optional part of a CEO Strategic Objective |

## 1. Purpose

Replace the executive MBO spreadsheet with one system to set, maintain, score and record MBOs for 20-22 executives. Scope: North America only, starting with the President of North America (decision 32, 26 Nov 2026). Executives do not write their own MBOs. Some executives have more than one form.

## 2. Guiding principles (must never be broken)

| ID | Principle |
|----|-----------|
| G1 | Looks professional. |
| G2 | Stable; inspires confidence. |
| G3 | A separate low-tech failsafe (one HTML page) is always available and is developed alongside the main app. |
| G4 | Can always export to the Korean Doosan HQ Excel format. |
| G5 | 100% local: no internet, no server, no cloud sign-in. |
| G6 | Aaron's scores are never shown on anything that goes to an executive. |
| G7 | Every change is recorded: what, who, when. |

## 3. Users

| ID | Requirement |
|----|-------------|
| U1 | Admins: Aaron, Won, Lexi. Full access. |
| U2 | Executives do not log in for the 2027 cycle. An executive view is designed now and switched on in a later version. |
| U3 | Each admin is identified by Windows sign-in name. No app password. |
| U4 | Easy enough that all three admins make their own edits. |

## 4. Platform and data

| ID | Requirement |
|----|-------------|
| P1 | Desktop app (same approach as the QMS Editor). |
| P2 | All data, change log and saved versions in one ordinary shared folder. |
| P3 | Each admin runs the app on their own PC against that folder. One editor at a time; others see "in use by ...". |
| P4 | Access is controlled by folder permissions. Data files are plain and readable (no encryption in the first version). |

## 5. Data model

| ID | Requirement |
|----|-------------|
| D1 | One master list of goals per year. Each goal exists once: strategic initiative, objective, definition of success, KPI, prior-year actual, rationale, Threshold (90) / Target (100) / Cap (120), milestones, scores. |
| D2 | A form belongs to one executive or one region (header: Name, Region, Position). An executive can have several forms. |
| D3 | A form holds no goal data of its own. It points to master-list goals and gives each a weight. |
| D4 | Targets are the same for everyone who shares a goal. Who has a goal is chosen for each goal: a cascaded goal does not go to every executive automatically. An admin selects the executives of a cascaded or shared goal in one list, and selects the cascaded goals of a new executive (none is selected at first). (Changed 27 Nov 2026, decision 107.) One view shows every executive against every cascaded goal, with the weight where the executive has the goal; an admin changes it there too. Wherever a cascaded goal is not with everyone, the count says so ("15 of 16"). (Decision 109.) |
| D5 | Every goal has a level. Colour follows the level automatically: Grey = cascaded from CEO or region head; Green = shared with other VPs (business-unit level); White = individual. |
| D6 | Cascade map: CEO Strategic Objectives -> key strategic initiatives, where an objective is broken down into them -> President of North America -> NA executives. A CEO Strategic Objective may or may not have initiatives; a goal with no initiative comes straight from the objective. The President's form holds the main objectives the others are scored on. (Changed 26 Nov 2026, decisions 32 and 33: North America only. Changed 27 Nov 2026, decision 94: "CEO MBOs" renamed "CEO Strategic Objectives", to set the CEO's objectives apart from an executive's MBO; initiatives are optional.) |
| D7 | Projects sit under a goal as milestones, for information only. The executive is scored on the overall goal. |

## 6. Weights

| ID | Requirement |
|----|-------------|
| W1 | Each form's weights total 100%. |
| W2 | Each goal carries a default weight from the region. It can be overridden per executive. |
| W3 | A weight that differs from the region weight is flagged. |
| W4 | A draft that does not total 100% can be saved with a red warning. It cannot be locked or scored until it totals exactly 100%. |

## 7. Yearly cycle

| ID | Requirement |
|----|-------------|
| C1 | Four phases: Draft -> Locked -> Scoring -> Closed. Only an admin moves the phase. |
| C2 | Draft: Aaron builds the first draft (targets, caps, weights) and revises it with each executive individually. "Agreed with the executive" is taken away by a change to what was agreed, and returns when the MBOs are exactly as agreed again. (28 Nov 2026, decision 130.) |
| C3 | Locked: targets and weights frozen. |
| C4 | Scoring: late October forecasted score for MyHR; then self-evaluation, review and final score. |
| C5 | Closed: read-only record of the year. |
| C6 | A new year starts with the same executives and an empty master list. Goals, weights, targets and scores are not carried over: goals are written new each year (from 2028). Whether the executives are carried over is to be confirmed. (Changed 27 Nov 2026, decision 107.) |
| C7 | 2027 is built fresh in the app. No import of the old workbook. Paste-from-Excel for lists: objective, strategic initiative, KPI, threshold, target and cap, with a list above each pasted column that says what it is. (28 Nov 2026, decision 130.) |

## 8. Scoring (Release 2)

| ID | Requirement |
|----|-------------|
| S1 | Score per goal = Impact (quantitative) + Mgmt (qualitative) = Total. Form score = sum of weight x score. |
| S2 | Every score is for one executive, also on a cascaded or shared goal: each executive is reviewed and scored for their own part in it. No score flows from one executive to another. (Changed 27 Nov 2026, decisions 100 and 107.) |
| S3 | Three score sets per goal: Executive self-evaluation, Aaron's review, President final (official). |
| S4 | Shown side by side; differences between Aaron and the executive are highlighted. |
| S5 | Aaron's set is hidden from anything executive-facing (G6). |
| S6 | Score visibility is a show/hide switch controlled by an admin. (27 Nov 2026, decision 112: the President final score may be shown to the executive. Aaron's set stays hidden, G6.) |
| S7 | A management / qualitative adjustment is allowed at year end. |
| S8 | Self-review through Microsoft Forms. Each executive has a form of their own, made by an admin in about one minute from a Word file the app writes ("Quick import"), with the Doosan Bobcat color and logo. The app guides the admin in four steps, keeps the link of each form and writes the email that carries it. The executive types a result and a comment for each goal and submits. An admin opens the results workbooks of the forms in the app, sees each executive's answers and accepts them into the self-evaluation. This one step needs the internet and Microsoft 365; the app itself sends nothing (G5). (Added 27 Nov 2026, decision 112; changed 28 Nov 2026, decisions 120 and 121.) |
| S8 | Stores the forecast and the MyHR MBO forecasted score per goal. |

## 9. History

| ID | Requirement |
|----|-------------|
| H1 | Automatic change log: what changed, old value, new value, who, when. Cannot be edited. An undo is a line of its own that names the lines it takes back. The list on screen (all changes, or those of one executive) downloads as a table for Excel. (28 Nov 2026, decision 130.) |
| H2 | Named versions, modelled on SharePoint / OneDrive version history: save under a name; list shows name, who, date. |
| H3 | Any version can be restored at any moment. Restoring never deletes anything. |
| H4 | Any two versions can be compared. |
| H5 | A version is saved automatically at each phase change. |

## 10. Screens

| ID | Screen | Content |
|----|--------|---------|
| V1 | Overview | Every executive and form, status at a glance: weight total, flags, scores in, phase. |
| V2 | Form | One form as a wide landscape table in template column order. Targets, current-year KPI / forecast and MyHR forecasted score visible without sideways scrolling. |
| V3 | Master list | All goals, who carries each one, cascade map. |
| V4 | History | Saved versions and change log. |

## 11. Export

| ID | Requirement |
|----|-------------|
| E1 | HQ Excel export in the layout of the 2026 MBO Template: one workbook, one tab per form, same columns in the same order, same three colour codes, plus the cascade map tab. |
| E2 | Plain values only. No links between tabs. |

## 12. Failsafe

| ID | Requirement |
|----|-------------|
| F1 | One self-contained HTML page. Opens in any browser. No installation, no login. |
| F2 | Reads the same data folder as the main app. |
| F3 | Shows every form, the master list, scores and saved versions. Prints and exports to Excel. |
| F4 | Read-only. |
| F5 | Built, tested and version-numbered with every release of the main app. |

## 13. Releases

| Release | Due | Content |
|---------|-----|---------|
| 1 | Mid-February 2027 | Sections 3-7, 9-12 (no scoring). |
| 2 | Before late October 2027 | Section 8. |

## 14. Open items (confirm with Aaron / Lexi)

| ID | Item |
|----|------|
| O1 | Rule for turning an actual result into the Impact score between Threshold, Target and Cap. |
| O2 | Scale and limits of the Mgmt score and of the year-end adjustment. |
| O3 | How large a gap between Aaron's and the executive's score triggers a conversation. |
| O4 | Meaning of the value 400 in the template header. |
| O5 | Dates of the late-November / early-December and January steps. |
| O7 | How a goal is scored at review time. Gust, 27 Nov 2026: a score runs from 0 to 200, most land between 90 and 120 (threshold 90, target 100, cap 120). Is that one number for each goal, or the total of Impact + Mgmt as in the HQ template? What are the limits? |
| O6 | The full MBO workbook (only one example tab has been seen). |
