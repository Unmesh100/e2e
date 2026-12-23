---
'@e2e-dev/core': patch
---

Fix `screen.startRecording()` after attempt video fails to start. The runner discards partial footage before letting the screen start a new recording.
