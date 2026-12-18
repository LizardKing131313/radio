## Why

The admin console is difficult to operate on a wide screen: playback controls are separated from the live state,
catalog and queue use uneven columns, and queue order cannot be changed without repeating enqueue actions.

## What Changes

- Rework the admin layout into a wide four-column workspace with independently scrollable lists.
- Use consistent track cards, icon actions, and accessible tooltips.
- Support dragging catalog tracks into the end of the queue and reordering pending queue items.
- Keep playing and already-reserved Liquidsoap items fixed so the UI cannot promise an order the playback engine cannot
  apply.

## Capabilities

### New Capabilities

- `admin-queue-drag-drop`: Wide admin layout and drag-and-drop queue controls.

### Modified Capabilities

- `api-surface`: Add authenticated queue append and pending-order mutation behavior.
- `queue-playback`: Define which queue lifecycle states may be reordered.

## Impact

- Affected code: admin frontend, shared API client, queue repository, API schemas/routes, and tests.
- No new runtime dependency or database migration is required; existing `sort_key` values are reused.
