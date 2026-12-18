## MODIFIED Requirements

### Requirement: Queue lifecycle ordering

The playback queue SHALL treat pending items as reorderable and shall not claim to reorder items already handed to
Liquidsoap.

#### Scenario: Pending order is persisted

- **WHEN** the queue repository receives a complete pending ID order
- **THEN** it assigns sort keys in that order within one transaction

#### Scenario: Reserved item is protected

- **WHEN** a reorder request includes a queued or playing item
- **THEN** the request is rejected
- **AND** the existing queue order remains unchanged
