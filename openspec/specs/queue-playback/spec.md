## Purpose

Defines how manual queue entries become audible playback. PostgreSQL is the source of truth for queue state, while
Liquidsoap request.queue is the playback integration point.

## Requirements

### Requirement: Queue state synchronization

The queue-player worker SHALL synchronize PostgreSQL queue entries with Liquidsoap request.queue metadata.

#### Scenario: Pending entry is queued

- **WHEN** a pending queue entry references a playable audio file
- **THEN** queue-player marks it queued and pushes the URI to Liquidsoap request.queue

#### Scenario: Liquidsoap starts queued entry

- **WHEN** Liquidsoap writes nowplaying metadata with the queued entry identifier
- **THEN** queue-player marks the matching PostgreSQL entry as playing

#### Scenario: Liquidsoap returns to library playback

- **WHEN** nowplaying metadata no longer references the active queue entry
- **THEN** queue-player marks the entry done if playback completed successfully

### Requirement: Queue failure visibility

Queue playback failures MUST be persisted in PostgreSQL instead of being hidden in logs only.

#### Scenario: Missing audio file

- **WHEN** a queue entry points to an audio path that cannot be played
- **THEN** queue-player marks the entry failed with enough detail for API/admin visibility

### Requirement: Track-sensitive playback

Manual queue playback SHALL avoid interrupting the currently playing track unless an explicit admin skip command is
used.

#### Scenario: Admin appends track

- **WHEN** an admin appends a track to the manual queue
- **THEN** Liquidsoap plays it at the next track-sensitive transition

#### Scenario: Admin skips current track

- **WHEN** an admin uses the skip control
- **THEN** the API sends the configured Liquidsoap telnet command and records the observable queue result

### Requirement: Queue lifecycle ordering

The playback queue SHALL treat pending items as reorderable and SHALL NOT claim to reorder items already handed to
Liquidsoap.

#### Scenario: Pending order is persisted

- **WHEN** the queue repository receives a complete pending ID order
- **THEN** it assigns sort keys in that order within one transaction

#### Scenario: Reserved item is protected

- **WHEN** a reorder request includes a queued or playing item
- **THEN** the request is rejected
- **AND** the existing queue order remains unchanged

### Requirement: Play-now jingle

An explicit play-now request SHALL be preceded by one random bundled jingle before the requested track starts.

#### Scenario: Admin starts a track immediately

- **WHEN** an admin uses the play-now control for a playable track
- **THEN** Liquidsoap plays one randomly selected jingle first
- **AND** Liquidsoap plays the requested track after the jingle completes

### Requirement: Play-now fallback

Play-now SHALL preserve an operator request by falling back to the normal pending queue when immediate playback is not
possible for a temporary or audio-readiness reason.

#### Scenario: Track is not ready

- **WHEN** an active track has no downloaded audio or its recorded audio path is missing
- **THEN** the stale cache state is reset and the track is added to the normal pending queue
- **AND** the API reports the fallback as an accepted queued request

#### Scenario: Immediate Liquidsoap command fails

- **WHEN** Liquidsoap rejects the immediate play-now command
- **THEN** the urgent queue item is marked failed
- **AND** a normal pending queue item is created for retry by queue-player
