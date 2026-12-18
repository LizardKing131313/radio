## MODIFIED Requirements

### Requirement: Admin mutations

The API SHALL require the configured admin session for queue and offer mutations that change playback or moderation
state.

#### Scenario: Append a normal queue item

- **WHEN** an authenticated client posts a valid track ID to `/api/queue/append`
- **THEN** the API creates a pending queue item using normal end-of-queue ordering

#### Scenario: Reorder pending queue items

- **WHEN** an authenticated client posts the complete current pending queue-item ID order to `/api/queue/reorder`
- **THEN** the API persists that order atomically using queue sort keys
- **AND** returns the ordered queue entries

#### Scenario: Reject stale queue order

- **WHEN** the submitted order omits, duplicates, or includes a non-pending queue item
- **THEN** the API returns HTTP 409
- **AND** does not change any queue sort key

#### Scenario: Play-now falls back to queue

- **WHEN** an authenticated client requests play-now for an active track that is not downloaded or whose file is missing
- **THEN** the API resets stale cache state, schedules prefetch, and creates a normal pending queue item
- **AND** returns HTTP 202 with `status: queued` and the fallback reason

#### Scenario: Liquidsoap play-now failure falls back to queue

- **WHEN** Liquidsoap rejects an otherwise playable play-now request
- **THEN** the failed urgent item is recorded and a normal pending queue item is created
- **AND** the API returns HTTP 202 with `status: queued`
