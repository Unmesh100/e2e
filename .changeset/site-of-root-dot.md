---
"@e2e-dev/core": patch
---

Fix the child-frame site check for an app URL with a trailing DNS root dot, which treated every host under the last label as same-site.
