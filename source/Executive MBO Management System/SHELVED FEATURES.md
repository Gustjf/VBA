# Executive MBO Management System - Shelved features

Features that were built, worked, and were taken out on purpose. Each one is still in the Git history and can be brought back.
Read this before building something that sounds like one of them. Owner: Gust Faragallah.

## 1. Self-review by email: a file for the executive, answers back in an email

**Shelved 28 Nov 2026 (decision 120). Replaced by the Microsoft Forms self-review.**

### What it was

- The admin downloaded one HTML file for an executive and attached it to an email.
- The executive opened the file, typed a result and a comment for each MBO, and clicked "Send to Aaron". The email program opened with the answers in a new email.
- The admin copied that email and pasted it into the app ("Add a reply"). The app read the answers and showed them for review.

### Why it was shelved

Gust, 28 Nov 2026: too confusing, with the copying and pasting.

- Chrome and Edge on Windows open no email from a link longer than 2,048 characters. Short answers went in one click. Longer answers had to travel "packed" (a code in the email that nobody can read by eye) or be pasted into the email by the executive.
- The admin had to copy every reply out of Outlook and paste it into the app, one executive at a time.
- An executive who tidied the email (deleted the reference line, the end line, or part of the code) could break the reply.

### What it had that is worth knowing

Five simulated executives finished it (decision 118), and these parts worked well and may be wanted again:

- The page for the executive: cards numbered "1 of 10", typing saved automatically, "6 of 10 are filled in from before" with one click to continue, wording for phones.
- A reader for replies that survived quoting, double spacing, bullets, a deleted reference line and a deleted end line.
- Packing long answers with the browser's own compression, with a checksum (decision 119).

### Where it is

| What | Where |
|---|---|
| Last commit that has it | `6a3470e` on `main` ("long self-review answers go in one click, packed") |
| The executive's file | `Prototype/src/selfreview.js` (deleted) |
| Reading a reply | `parseSelfReply`, `findSelfCode`, `selfReplyFromPayload`, `selfReplyFits` in `Prototype/src/core.js` (deleted) |
| Screens | `dlgSelfReview` (email version), `dlgReply`, `readReply`, `replyOwner` in `Prototype/src/app.js` (replaced) |
| Tests | the "self-review" parts of `tests/run-tests.js` and `tests/motion-check.js` at that commit |
| Decisions | 112, 117, 118, 119 in `Design Requirements/executive-mbo-management-system-grill-notes.md` |

To look at it: `git show 6a3470e:"source/Executive MBO Management System/Prototype/src/selfreview.js"`.

### What stayed

Not shelved, and used by the Microsoft Forms self-review: the executive's own words in the self-evaluation (`item.self.result`, `item.self.comment`), reviewing before accepting, "Replaces", the "sent" and "received" marks, the Overview filter "No reply yet", and the words in the read-only copy.

### Also looked at and not built

- A draft email file (`.eml`) for long answers: as many clicks as pasting, and not every email program opens it as a draft.
- Several emails for one reply: more clicks.
- Our own page for typing, with Microsoft Forms only for sending: Gust chose typing directly in Microsoft Forms, which executives know.

## 2. One shared Microsoft Form with a personal pre-filled link for each executive

**Shelved 28 Nov 2026 (decision 121), the day it was built. Replaced by a form of their own for each executive.**

### What it was

- One form in Microsoft Forms for everyone: "Executive", "Reference", and for each of 10 places "Objective", "Result" and "Comment".
- The admin made it once and pasted one sample "pre-filled" link into the app. From it the app made a personal link for each executive that opened the form with their MBOs typed into the "Objective" boxes.
- One results workbook held every reply.

### Why it was shelved

Gust wanted a personalized form for each executive, where each MBO is a real question. In the shared form the objectives stood in boxes that the executive could edit, places that were not needed said "Not used", and a 11th MBO for one person meant a new form for all.

### What it had that is worth knowing

- Setup once (about five minutes) and one results workbook for everyone: less work for the admin than one form for each executive.
- Reading a sample pre-filled link to learn the address of a form and of each of its places (`parseFormsSample`).

### Where it is

| What | Where |
|---|---|
| Last commit that has it | `219f960` on `main` ("the self-review goes through Microsoft Forms; the email way is shelved") |
| Engine | `formsSlots`, `formsObjective`, `parseFormsSample`, `setForms`, `formsLink`, and the shared-table `formsReplies` in `Prototype/src/core.js` (replaced) |
| Screens | `dlgFormsSetup` and the shared-form `dlgSelfReview` in `Prototype/src/app.js` (replaced) |
| Decision | 120 in `Design Requirements/executive-mbo-management-system-grill-notes.md` |
