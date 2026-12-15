---
'e2e': patch
---

Fix `e2e explore` accepting a planner step or closing assessment made only of padded digit runs, which `repairPlan` then turned into an empty step and aborted the run.
