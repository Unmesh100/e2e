---
'e2e': patch
---

Fix `--last-failed` so a blocked rerun shows as `failed` in the folded report when it carries a non-blockable failure or a run error. If every failure is blockable and there are no run errors, the report stays `blocked`.
