# Find the first divergent state

Record a trace of the failing path using the installed runner. With Playwright Test, run the affected file with `--trace on` and inspect the trace locally. Treat traces as sensitive because they can contain headers, screenshots and payloads.

| Symptom | Investigation |
| --- | --- |
| Element detaches during input | Look for hydration or a second mount. Wait for the final control to become actionable and locate it again through its role. |
| Multiple matches | Scope to the named dialog, row or region. Check whether two copies are visible. Picking the first hides ambiguity. |
| Hover disappears | Check whether scrolling or layout changes move the target out from under the pointer. Scroll into view, then hover. |
| Save appears successful but vanishes | Inspect the write response, then load the record through an independent read. Check identity, revision and pending state. |
| Cold run fails, retry passes | Inspect the first network and console errors, redirects, worker startup and development-server reloads. Repeat with a clean profile. |
| Two tabs agree suspiciously quickly | Check which storage they share. Use distinct browser contexts and users for remote delivery. |

Register event waits before initiating fast actions. Await a meaningful transition rather than a fixed number of animation frames. Close only the contexts and servers the test owns.
