---
name: performance
description: "Investigate slow startup, input delay, memory growth or a performance budget with a reproducible workload."
---

# Measure the delay people notice

Pick a user action and a finish signal. For example measure from opening a large document until a keystroke is accepted. Record workload size and device. Separate cold launch, warmed interaction and recovery. Keep the same data, build mode and instrumentation across comparisons.

Use a short browser performance recording for rendering or the installed runtime's CPU profiler for server work. Locate the longest dependency on the critical path. Separate queuing, network, CPU and rendering. Inspect request counts and payload sizes before changing caches.

For growth over time, repeat a mount and teardown cycle. Compare retained objects after cleanup and identify the retaining path. Treat heap dumps and profiles as sensitive. Prefer a disposable session.

Change one thing and repeat the same measurement several times. Check correctness and memory alongside elapsed time. Keep a regression check for an important budget or stable cause such as one extra query per row. State the sample size and machine. A local microbenchmark cannot establish product latency.
