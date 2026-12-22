---
'@e2e-dev/core': patch
---

Treat a `unique()` value that appears as another parameter's object key as a `param-collision`, so a live step is not recorded with a templated key that replays to a different value.
