---
'@e2e-dev/mobile': patch
---

Fix `startVideo` leaving the handle marked as recording after the device refused the start or the call was already cancelled, which made every later `startVideo` fail with `a video is already recording`.
