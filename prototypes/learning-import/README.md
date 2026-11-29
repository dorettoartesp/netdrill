# Import content prototype

Route path: `/import`

## User stories

Content authors preview additions, warnings, and validation errors before confirming a JSON import. They can retry a failed save with the same upload.

## Responsive layout

- Mobile (< 768 px) uses one content column with wrapping navigation.
- Tablet (768–1023 px) places navigation on its own row and retains the two content columns.
- Desktop (≥ 1024 px) places navigation on one row and displays the content and supporting panel side by side.
- Both themes are available from the header.

## State matrix

| State | Preview behavior |
| --- | --- |
| Default | Upload field and valid/invalid samples |
| Hover | Links and controls highlight |
| Focus | Tab reveals the visible focus ring |
| Loading | Preview and confirm disable controls while saving or validating |
| Empty | No pack is selected initially |
| Error | Load the invalid sample, or select Simulate a save failure before confirming |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
