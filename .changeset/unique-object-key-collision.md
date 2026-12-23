---
'@e2e-dev/core': patch
---

Fix `unique()` replay when a fresh value also appears in another parameter's object key. The runner reports `param-collision` and skips recording the step.
