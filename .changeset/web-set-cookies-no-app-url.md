---
'@e2e-dev/web': patch
---

Fix `context.setCookies()` failing with `APP_URL_REQUIRED` on a target with no `app.url`, even for a cookie with an absolute `url` or a `domain`. Such cookies are now set as they are on a target with an app URL.
