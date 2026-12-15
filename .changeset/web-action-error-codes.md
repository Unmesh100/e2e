---
'@e2e-dev/web': patch
---

Fix `fill` on controls that cannot take text, uploading several files to a single-file input, and navigation to a `204 No Content` or download URL failing with `ENGINE_FAILURE` (exit 3) instead of a test error. They now fail with `ACTION_FAILED` or `INVALID_ARGUMENT`.
