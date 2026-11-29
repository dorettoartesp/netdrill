# Learning practice prototype

**Proposed route** `/practice`

Select an exercise format to review guided typing, blind recall, structured choice, and a simulated socket scenario. Use the theme control to review both palettes. The prototype uses static exercise data and simulates persistence locally. Typed commands are treated as text.

## Responsive layout and themes

Below 768px the controls move into one column and the terminal symbol buttons appear. Tablet and desktop show the exercise alongside the preview controls. Interactive controls use the established light and dark learning palettes.

## States

| State | Review |
| --- | --- |
| Default | Select one of four exercise formats. |
| Hover and focus | Use the pointer or Tab to inspect visible affordances. |
| Active | Validate a correct response to see a brief saving state. |
| Invalid response | Validate an empty or incorrect response. |
| Error and retry | Select Simulate a save failure and validate a correct response. Retry uses the original response. Editing clears the failed submission so the revised answer can be validated. |
| Scenario | Correctly identify the bind restriction to advance to service configuration verification. |
| Finished | Submit `:done`, reveal the answer, or save a correct response. |
| Keyboard | Enter inserts a line break. Ctrl+Enter validates. Enter submits a response consisting only of `:done`. |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
