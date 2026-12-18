## ADDED Requirements

### Requirement: Disk-aware download admission

Prefetch MUST reserve capacity before starting each new download, counting cold, hot and staging usage plus concurrent
reservations against its configured quota and free-space floor. Capacity deferral MUST preserve existing audio, failure
counters and blacklist state. Individual downloads MUST be bounded and reservations released on success, error or
cancellation.

Production defaults SHALL use a 1 GiB admission quota, 4 GiB free-space floor and 128 MiB maximum individual download.

#### Scenario: Cache or disk reserve is exhausted

- **WHEN** the next download reservation would exceed the cache budget or reduce free space below the configured floor
- **THEN** no new download starts and existing files/failure metadata are unchanged
- **AND** cache hits remain usable and downloads can resume when space returns

#### Scenario: Concurrent downloads compete for space

- **WHEN** downloads are scheduled concurrently near the quota
- **THEN** each admitted task reserves capacity before yielding
- **AND** remaining tasks defer without oversubscribing the budget

#### Scenario: Download completes or is interrupted

- **WHEN** a download succeeds, fails or is cancelled
- **THEN** its reservation is released
- **AND** an oversized new staging output is rejected before becoming catalog audio
