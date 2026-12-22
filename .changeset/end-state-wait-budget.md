---
'@e2e-dev/core': patch
---

Bound the end-state settle poll by the trace's `endWaitMs` instead of always polling for 15 seconds before checking the wait.
