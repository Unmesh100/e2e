---
'@e2e-dev/core': patch
---

Clear the attempt video holder and stop the failed start when an engine's `startVideo` rejects, so `screen.startRecording()` can run afterward.
