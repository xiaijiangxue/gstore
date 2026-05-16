# Pending Work Priorities

Last updated: 2026-05-16

## Priority Key

- `P0` - Must fix first. High confidence, user-facing or structural gap.
- `P1` - Should fix next. Useful cleanup or spec alignment with moderate risk.

## Open Items

*No open items remain.*

### Resolved

| Priority | Item | Resolution |
| --- | --- | --- |
| P0 | Move `view_history` schema creation into the Rust migration runner | `view_history` table creation added as migration v2 in `src-tauri/src/lib.rs`; lazy `ensureTable()` removed from `src/lib/db/view_history.ts`. |
| P1 | Align the i18n implementation with the planned reactive store shape | Accepted as intentional deviation — current pub/sub implementation works correctly, no rewrite needed. |

## Notes by Plan

### `fix-search-state-loss-on-tab-switch`

- No outstanding implementation gap found in the current codebase.

### `fix-release-download-not-responding`

- No outstanding implementation gap found in the current codebase.

### `feat-platform-smart-download`

- No outstanding implementation gap found in the current codebase.

### `feat-internationalization`

- Feature behavior exists, but the implementation shape differs from the plan.
- This is now an **intentional deviation** — the current pub/sub approach works correctly and no rewrite is planned.

### `feat-view-history-tracking`

- The user-facing history flow is present.
- ✅ Migration chain gap resolved — `view_history` table is now part of the Rust migration runner.

### `feat-ghunter-mvp-implementation`

- The core MVP is in place.
