# Observe completion

A command can acknowledge acceptance before the worker applies it. Trace what proves completion. Subscribe before starting work so a fast producer cannot outrun the observer.

| Behavior | Signal |
| --- | --- |
| A worker processed a job | Await the matching completion event or read the committed record |
| A consumer started | Signal readiness with a Deferred before sending input |
| An ordered stream emitted | Take the expected events from a Queue and compare their order |
| Work stopped | Interrupt the fiber, await its exit and observe the resource closing |

For scheduled Effect work, use the installed version's TestClock layer. Start the operation in a scoped fiber. Wait for the worker to schedule the delay, advance to just before the boundary and check that nothing fired. Advance across it and inspect one result. A virtual clock cannot advance a separate process or a browser's own timers.

For a real child process, wait for a ready message, socket or exit. Bound the entire operation with a diagnostic deadline. On expiry record the last observed event and exit status, then close the child. A larger sleep cannot establish readiness.
