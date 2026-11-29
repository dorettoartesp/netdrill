# Learning lesson prototype

**Proposed route** `/learn/linux.socket-inspection`

As a learner, I can read the lesson in order, jump to a section, inspect `ss` and `lsof` syntax, and select among their worked examples. I can open the related diagnostic procedure or skip to practice previews. The practice disclosures show prompts only. Terminal output is simulated.

## Responsive layout and themes

At 1024px and above, the persistent table of contents sits beside the lesson column. It remains alongside the article at 768–1023px. Below 768px it becomes an in-flow, two-column list preceding the lesson. Wide terminal output scrolls inside its own region. The header control switches themes and links retain the selection.

## States

| State | Review |
| --- | --- |
| Default | Context appears first. Worked examples start at the first authored example unless the URL selects another. |
| Hover | Links and native disclosure controls remain directly operable. |
| Focus | Links, selections, disclosures, and scrollable output display a visible outline. |
| Loading | Examples are local and change immediately. |
| Empty | The pilot includes concepts, commands, and worked examples. |
| Error | The prototype has no progress write or exercise submission. |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
