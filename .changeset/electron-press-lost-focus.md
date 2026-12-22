---
'@e2e-dev/electron': patch
---

Refuse `locator.press()` without sending the key when the element does not hold keyboard focus after focusing it.
