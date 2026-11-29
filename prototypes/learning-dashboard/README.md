# Learning dashboard prototype

**Proposed route** `/learn`

As a learner, I can start a recommended lesson, browse the pilot curriculum in its authored order, or visit the reference directly. The advanced socket example is available from the curriculum. The suggested preparation is advisory. The pilot currently contains one lesson, so this link opens an advanced worked example within that lesson.

## Responsive layout and themes

At 1024px and above, the recommendation and curriculum share a reading column with a reference preview alongside it. At 768–1023px the same columns narrow. Below 768px the reference follows the curriculum. The header control switches between the NetDrill dark palette and a light palette, and prototype links retain the selection.

## States

| State | Review |
| --- | --- |
| Default | The pilot curriculum and recommendation are available. |
| Hover | The lesson row and links respond to a pointer. |
| Focus | Keyboard navigation displays a visible outline. |
| Loading | Navigation uses local documents and has no pending operation. |
| Empty | The prototype uses the seeded curriculum, which has one lesson. |
| Error | The prototype has no curriculum request or write operation. |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
