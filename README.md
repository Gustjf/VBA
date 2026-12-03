# VBA: work macros and documents

Work VBA macros and everything around them: specs, manuals, plans, test tooling. Personal projects live in the `gustjf/ai` repo. The Prompt Helper and the Executive MBO Management System are copies of the same folders in `gustjf/ai`, not synced.

## Open these

**Standalone macros** (repo root): [FleetFuelReport.txt](FleetFuelReport.txt), [ConvertVisioToMacroVisio](ConvertVisioToMacroVisio), [ImportDiagramsToMasterVisio](ImportDiagramsToMasterVisio), [VisioToggleLayers](VisioToggleLayers).

**Prompts and specs to paste** go in [`Specs/`](Specs/): the presentation standard build spec, the flowchart pilot prompt, and the exam-style LaTeX specs.

**Finished documents** go in [`output/`](output/), one folder per project:

| Project | Start with |
|---|---|
| Open Orders / Order Intake / Inventory report | [open-orders-macro-manual.pdf](output/open-orders-intake-inventory/open-orders-macro-manual.pdf), [macro-instructions.md](output/open-orders-intake-inventory/macro-instructions.md), then the rest of [the folder](output/open-orders-intake-inventory/) |
| ESG Reporting macros | [Excel_Macros_Doosan_Bobcat_ESG_Reporting.pdf](output/ESG%20Reporting/Excel_Macros_Doosan_Bobcat_ESG_Reporting.pdf) |
| Prompt Helper | [prompt-helper-templates.pdf](output/Prompt%20Helper/prompt-helper-templates.pdf), [prompt-helper-screenshots.pdf](output/Prompt%20Helper/prompt-helper-screenshots.pdf); the app is [Doosan-Bobcat-Prompt-Helper.html](source/Prompt%20Helper/Doosan-Bobcat-Prompt-Helper.html) |
| Executive MBO Management System | [the prototype](source/Executive%20MBO%20Management%20System/Prototype/Executive%20MBO%20Management%20System%20-%20Tweaked%20UI.html) (open in Edge); an AI starts at [AI PROJECT CONTEXT.md](source/Executive%20MBO%20Management%20System/AI%20PROJECT%20CONTEXT.md) |
| Flowchart pilot | [flowchart-style-guide.pdf](output/flowchart-pilot/flowchart-style-guide.pdf), [flowchart-prompting-sheet.pdf](output/flowchart-pilot/flowchart-prompting-sheet.pdf) |

The Open Orders macro itself is [`source/open-orders-intake-inventory/build-open-orders-report.bas`](source/open-orders-intake-inventory/build-open-orders-report.bas) (import it into Excel).

## Behind the scenes

[`source/<Topic>/`](source/) mirrors `output/<Topic>/` and holds the `.bas` and `.tex` sources, the Python checkers, test fixtures and sample data. `./build.sh` turns `source/<Topic>/x.tex` into `output/<Topic>/x.pdf`.

[`MAP.md`](MAP.md) lists every file with a one-line description, in the same two sections.
