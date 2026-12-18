## ADDED Requirements

### Requirement: Wide admin workspace

The admin client SHALL provide a wide responsive workspace with four equal desktop columns for catalog, queue, history,
and offers, while preserving the existing statistics and runtime-status blocks.

#### Scenario: Desktop workspace

- **WHEN** an authenticated operator opens the admin client on a wide screen
- **THEN** catalog, queue, history, and offers are visible as four columns
- **AND** each column's list scrolls within the remaining viewport height

#### Scenario: Playback controls

- **WHEN** the admin header is rendered
- **THEN** it shows `On Air`, the current track, refresh, skip, and logout icon buttons
- **AND** each icon button has an accessible label and desktop tooltip

### Requirement: Drag-and-drop queue controls

The admin client SHALL allow an operator to drag a catalog track into the queue and reorder pending queue cards.

#### Scenario: Add catalog track by drop

- **WHEN** an operator drops a catalog track onto the queue
- **THEN** the client appends that track to the pending queue
- **AND** refreshes queue data after the mutation succeeds

#### Scenario: Reorder pending items

- **WHEN** an operator drops one pending queue card on another pending queue card
- **THEN** the client submits the complete pending queue-item order
- **AND** refreshes the queue after the server accepts it

#### Scenario: Fixed playback items

- **WHEN** a queue item is playing or already reserved for Liquidsoap
- **THEN** the item remains visible as a track card
- **AND** the client does not offer it as a reorderable drag source

### Requirement: Track cards in queue history

The admin client SHALL render queue history entries using the same track-card information as the active queue.

#### Scenario: History entry

- **WHEN** queue history contains a completed, skipped, or failed item
- **THEN** the history column shows its track title, channel, duration, status, and failure detail when present

#### Scenario: Mobile workspace tabs

- **WHEN** an operator opens the admin client on a narrow viewport
- **THEN** catalog, queue, history, and offers are shown as tabs
- **AND** only the selected panel is visible

### Requirement: Honest play-now feedback

The admin client SHALL distinguish immediate playback from a fallback queue insertion.

#### Scenario: Immediate playback succeeds

- **WHEN** the play-now API returns `status: playing`
- **THEN** the UI reports that the track was sent to air immediately

#### Scenario: Immediate playback falls back

- **WHEN** the play-now API returns HTTP 202 with `status: queued`
- **THEN** the UI reports that immediate playback was unavailable
- **AND** includes that the track was placed in the queue
