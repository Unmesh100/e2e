---
'@e2e-dev/decision': patch
---

Fix `agent.assert(..., { vision: 'only' })` on the decision executor silently judging the semantic tree when pixels were withheld. It now returns an inconclusive assertion instead.
