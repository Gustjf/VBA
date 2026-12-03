# Prompt Helper - demo run sheet and test script

For V0.99998 (29 Nov 2026). Two parts: the test you run on Premium before the meeting, then the 15-minute demo.

## Part 1 - Test script (Premium, about 45 minutes)

Nothing in this version has been run in real Copilot yet. The page, the buttons and the template were tested on Gust's
home PC; the prompts were not. This test decides which of the three routes stays.

### Before you start: five checks
| # | Check | Write down |
|---|---|---|
| 1 | Open Microsoft Copilot from the desktop (Start menu or taskbar). | What the app is called there |
| 2 | Open the model picker. The steps name **Claude Opus** and **GPT-6.1 Sol**; the GPT name came from web research. | Every entry, word for word |
| 3 | Is **Cowork** in the list on the left, and does it start? | Yes / No / Asks for billing |
| 4 | Click **Download template**. Does Edge block it? Does PowerPoint open it in Protected View? | What you had to click |
| 5 | PowerPoint route only: does Copilot in PowerPoint work on the template straight from Downloads, or must it be saved to OneDrive first? | What you had to do |

### Three screenshots to take
The page shows a drawn illustration wherever a real picture would help, each marked "Illustration". Take these with
Win + Shift + S, in a new chat with no history showing, and save them as PNG:

| File name | What to capture | Where it goes |
|---|---|---|
| `01-label.png` | Your name and the label under it in Copilot. One on Premium and, if a colleague can, one on Basic (`01-label-basic.png`). | Kept for reference: the app no longer has a licence screen |
| `02-model-picker.png` | The model picker open, with Claude Opus chosen. | Last screen, "Pick the strongest model" (shown when the licence is Premium) |
| `03-attach.png` | The message box with the + button, after the template is attached. | Last screen, in place of the drawing of the Copilot chat |

### Turn on test mode first
The three routes are hidden from colleagues. **Click the version number in the top bar three times.** It then reads
"<version> · test" and the Details screen shows "Where will you paste the prompt?". Three more clicks turn it off;
turn it off before the demo.

### The three runs
Use the same answers each time, on a real topic that has emails and files behind it. On the Details screen set
"Which Copilot do you have?" to **Premium** (the route switch only shows then). Leave the question count at the
default, **About 3**.

| Run | "Where will you paste the prompt?" | Time to a finished presentation | Built from the named layouts? | Logos intact? | No [bracket] text left? | The 3 scripted questions, word for word, one at a time? | Headlines 10 words or fewer? | Looks right? (1-5) |
|---|---|---|---|---|---|---|---|---|
| A | Chat | | | | | | | |
| B | PowerPoint | | | | | | | |
| C | Cowork | | | | | | | |

Then one run each of **Step-by-Step Guide** and **Test My Plan** on the winning route.

Then the two checks that are new in V0.995:
- **Not sure:** set the licence to **Not sure** and run the Presentation once more. Does Copilot say whether it can
  search your emails and files, and then behave as it said?
- **A weak model:** run the Presentation once with the model picker left on **Auto** (or the weakest entry). Does it
  still ask the three questions one at a time, word for word, and keep the list of what each answer changes to
  itself? Answer one question
  with "you decide" and check that Copilot says which answer it chose.

Then the three checks that are new in V0.99993 (the tables). Use **Give an update**, 15 minutes, and attach a workbook
with plan and actual numbers:
- **Scorecard:** does Copilot fill the table cell by cell, with your numbers exactly as the workbook shows them? Does
  it delete a row or a column it has no numbers for, or leave [brackets] behind?
- **Status:** does each row say As planned, Ahead of plan or Behind plan, and is the dot amber where a measure is behind?
- **Rows:** on the Steps slide and the Next Steps slide, did Copilot add or delete rows to fit your facts, and does
  the table still look like the template's?

Then one check that is new in V0.99995: choose **Business review** and **One page**. Is the result still one slide?
Does every block keep its label and at most three short lines, and does nothing run outside its box?

Last, a style check: set **Direct**, **Short** and **Table** under **More options** (on the Details screen), run Test My Plan
again and compare the two answers. Note whether each of the three choices is visible in the reply.

### What to bring back
- The table above, filled in.
- The winning presentation, and the worst one (both are useful).
- Anything Copilot said it could not do, word for word.
- Where Copilot ignored the prompt (for example: left text in [square brackets], changed colors, asked several questions at once, wrote long slides).

The losing routes come out, the "Test mode" switch goes away, and the prompt is tuned to what you saw.

### Basic
Not tested. If a colleague with Copilot Chat (Basic) can do run A once, keep their result: it is the
"before" picture for the licence argument in the demo.

## Part 2 - The 15-minute demo

**The one idea:** Copilot is already good. What most people are missing is a good prompt and a template.

| Time | What you do | What you say |
|---|---|---|
| 0:00 | Type a one-line ask into Copilot ("make me a presentation about X"). Show the generic result. | "This is what most of us get. It is not Copilot's fault." |
| 1:30 | Open the Prompt Helper. Pick Presentation, answer the 5 questions, tap Premium. | "Five short answers. Under a minute." |
| 2:30 | Download template and attach it, copy prompt and paste it, send. Point at the drawing: plus button, message box, Send. | "One prompt, one file. Nothing to install." |
| 3:30 | While Copilot searches: show "Your prompt tells Copilot" on the last screen, then click "Show the whole prompt". | Talking points 1 to 3 below. |
| 5:00 | Copilot shows its sources, then asks 3 short questions, one at a time. Answer each with a letter. | "It found my emails and files itself. Each question is one line, and I answer with a letter." |
| 6:00 | While it builds: open the downloaded template and show its ready slides with their [bracket] instructions. | Talking point 4. |
| 9:00 | Open the finished presentation. Walk the cover, the Statement slide, the Scorecard slide, the speaker notes. | Talking points 5 and 6. |
| 11:00 | Back in the Prompt Helper: Test My Plan on the presentation you just made. Take one practice question live. | "Now it argues with me before my manager does." |
| 12:30 | On the Details screen, click **More options**. Tap Direct, then Table, then Next steps; let them watch the example change. | "For the power user, there are extra options to craft the perfect prompt. Set it once and every prompt carries it." |
| 13:15 | Show the Basic result beside the Premium one. | "Same prompt. This is the difference the licence makes." |
| 14:00 | Split into two teams. Each makes a presentation or a step-by-step guide. | Where the file is, and that they can choose **Up to 10** questions under More options now that there is time. |

### Talking points
1. **It finds the facts, you do not paste them.** Premium searches emails, Teams, meetings and SharePoint before it asks anything.
2. **Every number shows its source.** Document and page, at the bottom of the slide. If two sources disagree it shows both and tells you.
3. **It interviews you.** One prompt turns Copilot from a guesser into an interviewer: one short question at a time, answered with a letter.
4. **The look is ours.** The template carries the Doosan Bobcat colors, logos and a layout for every kind of slide, so the AI fills in a design instead of inventing one.
5. **No word salad.** One point per slide, a headline of ten words at most, thirty other words at most. Read only the headlines and you get the story; the detail sits in the speaker notes.
6. **It never invents.** A missing fact becomes `[ADD: ...]`, so you can see what is still open.
7. **Strongest model on purpose.** The steps tell people to pick Claude or the newest GPT, which follow long instructions far better than the default.
8. **It answers your way.** Direct or gentle, three lines or the full reasoning, bullets or a table: "More options" sets it once.

### If something goes wrong on the day
- **Copilot is slow or fails:** have the presentation from your test run open in another window and switch to it.
- **The model picker looks different:** say so and pick the closest entry; the steps already say what to do when only "Auto" shows.
- **No network:** the Prompt Helper itself works offline; walk the three screens and show the saved presentation.

### Before you start the demo
Press **F11** for full screen: on a 1080p projector the app then scales up to fill it. Check test mode is off (the
version number shows no "· test").

Open "More options" and click **Reset to normal**, unless you want your rehearsal settings (for example Direct or Table) in the live prompt. They are remembered on the PC.
