---
name: performance
description: Investigate a user-visible slowdown or validate a meaningful performance budget.
---

# Measure the operation people notice

Choose a representative workload and device. For example, measure from opening a project to the first editable frame with a realistic history. Separate cold and warm runs. Reproduce with the same data and configuration before and after the change.

Use a browser performance trace or runtime profiler to locate the expensive step. Check correctness alongside timings. If an extra query per row caused the problem, a query-count assertion may protect it more reliably than a wall-clock threshold.

Keep a benchmark when it supports an actual decision. The [SQLite example](../../../examples/shared-state/GUIDE.md) has a local benchmark specific to its in-memory workload.
