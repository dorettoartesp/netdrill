# Learning review prototype

**Proposed route** `/review`

Open `index.html` to preview the review settings and competency evidence. The pilot fixtures represent Linux socket inspection and do not use learner records.

## User stories

- As a learner, I want to set the duration, topics, and balance of my session so I can choose how to spend my study time.
- As a learner, I want to see due work and the basis for recommendations so I can decide what to study.
- As a learner, I want to see what my recorded attempts support so I can distinguish demonstrated recall from unknown evidence.

## Responsive layout and themes

Below 768px, settings and results stack in one column. At 768px and above, settings remain alongside results. Chromium checks covered 390px, 768px, and 1440px. The theme control switches between the established light and dark palettes.

## States

| State | Review |
| --- | --- |
| Hover and focus | Hover over the preview button or use Tab to inspect the visible focus outline. |
| Loading | The standalone preview recalculates synchronously. The proposed screen should manage loading when requesting a session or evidence. |
| Advisory prerequisite | Follow the TCP and socket states link to refresh relevant concepts in the lesson. |
| Default | The 30-minute preset previews approximately 15 minutes of review, 9 of practice and 6 of learning. |
| Untimed and filtered | Change duration or select Linux, then preview the session. |
| Invalid allocation | Enter shares that do not total 100 and preview the session. |
| No reviews due | Select the corresponding preview data and confirm scheduled items are absent. |
| Evidence unknown | Select No recall evidence and verify no score is displayed. |
| Responsive and theme | View both themes and use Tab at mobile, tablet and desktop widths. |

## Approval log

- Status: APPROVED
- Approved by: Repository owner
- Date: 2026-11-29
