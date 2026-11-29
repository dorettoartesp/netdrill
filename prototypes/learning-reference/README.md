# Technical reference prototype

**Proposed routes** `/reference` and `/reference/[id]`

As a learner, I can search the pilot's command names, option forms, arguments, concepts, and procedure independently of curriculum progress. Opening a result moves focus to its detail. The prototype preserves the query and selected result in its URL. A related link outside the current search opens its detail in the full catalog.

## Responsive layout and themes

At 1024px and above, the search and result list sit beside the selected reference. At 768–1023px the search column narrows. Below 768px the results form two columns, followed by the selected reference. Terminal output scrolls inside its own region. The header control switches themes and links retain the selection.

## States

| State | Review |
| --- | --- |
| Default | The full pilot catalog opens with the `ss` reference selected. |
| Hover | Result rows and links respond to a pointer. |
| Focus | Controls and the selected detail support keyboard navigation. |
| Loading | Submitting a search disables its button and announces progress during a short simulated delay. |
| Empty | Search for `nonexistent-reference` to see recovery text. |
| Error | Expand **Prototype state preview** and select **Show search error**. Submit a search to recover. |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
