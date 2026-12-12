---
name: desktop-testing
description: "Verify installed desktop behavior, shell integration, native windows, IPC, file handling, updates or process lifecycle."
---

# Verify the desktop boundary

Identify the executable, build, profile and service process. Launch an isolated development instance using supported project options. Keep existing user sessions and OS preferences intact. Check that the attached window belongs to the intended build before interacting.

Trace one action across the renderer, native bridge and host. For example, open a disposable file, edit it, save via a keyboard shortcut, quit completely and reopen it. Inspect the saved bytes independently. Try cancellation and an unavailable path.

If a browser version works but desktop fails, check bridge registration, sandbox permissions, process logs and window focus in that order. Distinguish closing a window from quitting the application. Test a packaged build for claims about packaging, startup or updates.

Inspect native menus, keyboard conventions and multiple windows when relevant. Use an isolated profile for theme changes. Remove temporary files and stop only the instances you started.
