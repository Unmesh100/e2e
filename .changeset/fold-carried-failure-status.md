---
'e2e': patch
---

Fix a `--last-failed` rerun that stayed `blocked` in its folded report when a test carried from the previous run had failed. The folded status is now `failed` whenever a carried failure exists, matching the documented contract.
