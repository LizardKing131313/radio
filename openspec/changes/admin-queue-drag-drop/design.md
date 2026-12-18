## UI architecture

The admin app keeps its existing metrics, runtime, authentication, and mutation flows. The header owns playback
controls. The lower workspace is a responsive four-column grid; each panel owns a scrollable list so a long catalog or
history does not push controls off-screen.

Native HTML5 drag-and-drop is used to avoid a new dependency. Catalog cards carry a track payload. Pending queue cards
carry a queue-item payload. Playing and queued items are rendered as fixed cards because queued items have already been
handed to Liquidsoap.

## Queue ordering

The database already orders pending work by `sort_key`. The reorder endpoint validates that the submitted IDs are the
complete current pending set, then assigns descending numeric keys in one transaction. This makes stale or partial
browser updates fail with a conflict instead of silently dropping queue entries.

Dropping a catalog track uses the existing pending queue insertion path with a normal end-of-queue sort key. The
existing
"next" button remains a priority insertion and is not changed.
