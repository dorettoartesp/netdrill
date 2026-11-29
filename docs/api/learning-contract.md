# Learning pack authoring API

The authoring endpoint accepts and exports [`netdrill.pack/v2`](learning-pack.schema.json). Both methods require a signed, unexpired `netdrill_session` cookie. Production requires an explicitly configured `SESSION_SECRET`. Responses use `Cache-Control: no-store` because a pack contains authored answers.

## Preview and import

Send `POST /api/learning/import` with one UTF-8 JSON pack. Use `?dryRun=true` to preview the proposed changes against the current catalog. The server limits the streamed body to 2 MiB (2,097,152 bytes).

A successful preview or import returns HTTP 200. This example previews a pack with eight new records and one changed record.

```json
{
  "ok": true,
  "dryRun": true,
  "summary": { "created": 8, "updated": 1, "unchanged": 0 },
  "warnings": [
    {
      "path": "commands[0].examples",
      "code": "example-count",
      "message": "Review progressive example coverage. Aim for 8–15 meaningful examples for rich commands or justify fewer."
    }
  ]
}
```

Counts include the topic and each submitted entity. Editorial warnings allow the import to proceed. A preview writes no content or schema and leaves a fresh local database file uncreated. An import validates the merged catalog and applies the changes in one write transaction. Committed imports require a file-backed or remote libSQL database. In-memory databases support preview and export. Stable IDs preserve attempts, review state, and lesson progress. Records omitted from a pack stay in the catalog. Repeated imports of identical bodies preserve their timestamps.

Once an exercise has an attempt, change its ID when changing its question, response, observation, hints, competency attribution, execution mode, or scenario transitions. Explanatory text and scenario feedback may be revised in place. Old exercise IDs retain their learner history.

## Export

Send `GET /api/learning/import?topic=linux` to export one topic. The response is the v2 pack itself. Modules and lessons are ordered by authored position and then stable ID. Other collections are ordered by stable ID. Array order inside a record, including lesson sections and scenario steps, is preserved.

Exported packs contain authored content, including answer specifications. They exclude attempts, review history and state, and lesson progress. If a pack references another topic, import the referenced entities into the destination before importing the pack.

## Errors

Errors share the shape `{ "ok": false, "issues": [{ "path": "", "code": "...", "message": "..." }] }`. An empty path indicates a request-wide issue. Validation errors can identify paths in the uploaded pack or retained catalog records. Consumers can use each machine-readable `code` independently of the explanatory `message`.

| Status | Meaning |
| --- | --- |
| 400 | Invalid JSON, an invalid topic parameter, or a pack that fails structural or semantic validation. |
| 401 | Missing, invalid, or expired authoring session. |
| 404 | No content exists for the requested topic. |
| 413 | The request body exceeds 2 MiB. |
| 500 | Authoring storage is unavailable, the storage does not support commits, or the transaction failed. |

### Lesson progress

`POST /api/learning/lesson-progress` requires a valid signed session. Submit
`{"lessonId":"linux.socket-inspection","status":"opened"}` or use `"completed"` to
record completion. The route returns 400 for invalid input, 401 for missing or
invalid authentication, and 404 for an unknown lesson. Reopening a completed
lesson preserves its completion. This record does not change mastery.

The Learn pages link to exercises using `/practice?exercise=<id>`. The practice
route is delivered in Task 8. Learn pages load public lesson and reference content
and use exercise IDs for links without reading the private exercise records.

### Assessment and review

Guided typing exercises are eligible only for guided mode because their prompts
may include the typing target. Attempt entry points and review selection use the
same eligibility rule. Practice and review receive question text, response
controls, and any observation needed to answer the current question. The server
retains the answer key, hints, explanations, rubrics, related learning material,
and future scenario steps until the appropriate action or outcome.

Completed scheduled reviews grade an unaided success as 5 on the first attempt,
4 after one error, and 3 after multiple errors. Assistance limits the grade to 2,
an unsuccessful completed attempt receives 1, and explicit no recall receives 0.
Guided, voluntary, incomplete, and manual assessments produce no scheduled
review grade.

### Attempts

Signed learner sessions can fetch a blind preview with
`GET /api/learning/exercises/:id`. Guided prompts are available only by starting
a guided attempt. `POST /api/learning/attempts` accepts either
`{ "operation": "start", "exerciseId": "...", "mode": "practice" }` or
`{ "operation": "action", "attemptId": "...", "actionId": "...", "expectedVersion": 0, "action": { "type": "hint" } }`.
The start mode is `guided`, `practice`, or `review`. Action types are `submit`,
`hint`, `reveal`, `self-assess`, and `finish-no-recall`. Submissions carry
a typed `response` with `{ "type": "text", "text": "..." }` or
`{ "type": "choice", "optionId": "..." }`. Attempt and action identifiers are UUIDs.
Requests over 100,000 UTF-8 bytes return 413. Invalid and unknown inputs return
400 and 404 respectively. A stale version or superseded review cycle returns 409.

The response is the committed public snapshot. Read it after reload with
`GET /api/learning/attempts?id=<attempt-id>`. Session authentication applies
to all operations and responses are not cacheable. Retry a failed save with the
same action ID. Reveals are recorded before returning the answer. Guided,
practice, and manually assessed attempts do not change scheduling. A review is
bound to the cycle visible when it starts; a parallel completion cannot
advance the next cycle. The server stores one event per completed scored review
and uses SM-2 to update its schedule in the same transaction.

### Review planning

Review previews do not change schedules. The review queue admits eligible exercises with a recorded due date at or before the preview time. Timed plans allocate 50% to review, 30% to targeted practice, and 20% to learning by default. Unused time can be assigned to another eligible item that fits. Items default to three minutes for an exercise and ten minutes for a lesson when no estimate is authored. Untimed previews list all eligible items.

Competency summaries count completed attempts and compute recent accuracy from up to ten unaided, automatically scored attempts. Guided, assisted, or self-assessed attempts do not establish unaided accuracy. Prerequisites are advisory. A completed prerequisite lesson or recent unaided evidence for each of its competencies can satisfy the recommendation heuristic.

### Learning workspace transition

The signed learning workspace is available at `/` and `/import`. Legacy drills and pack authoring remain available at `/legacy` and `/legacy/import` during validation. Bookmarked session queries on the former home route redirect to the legacy route. These paths continue to use the existing application database during the transition.
