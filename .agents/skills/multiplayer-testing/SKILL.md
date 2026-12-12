---
name: multiplayer-testing
description: "Verify optimistic changes, concurrent writers, presence, reconnect, visibility and eventual convergence."
---

# Observe two independent actors

Use separate profiles or devices with independent storage. Confirm actor identities and a common starting revision. Establish what should happen to concurrent intent, including who may see each update.

Try one edit while a second actor watches. Observe the immediate local response, durable result and remote view separately. Then lose the acknowledgement after commit. Let the second actor make a newer edit and retry the first operation. Verify one application of the first intent, preservation of the later state and convergence after reconnect.

For offline conflicts, preserve the unresolved draft and exercise the recovery UI. For presence, leave or revoke access while following and inspect what the other actor can still see. Check a fresh read to distinguish transient agreement from persistence.

Factory's optional example demonstrates a lost acknowledgement. In its directory run `bun run walk` after the documented Chromium setup. Its intercepted transport cannot establish production authorization or delivery. On failure, align actor, operation and revision across clients to find the first divergence.
