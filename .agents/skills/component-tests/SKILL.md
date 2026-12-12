---
name: component-tests
description: "Choose and run an isolated component test for browser layout, keyboard behavior, hooks or interaction state."
---

# Exercise a real component

Keep a pure state transition in a unit test. Use a component mount when DOM lifecycle, focus, geometry or integration with a real hook changes the outcome. Use the application when the failure depends on navigation, storage or another process.

Find the package's existing mount helper or story. Mount the production component with its actual theme, relevant providers and a realistic parent size. Provide external inputs before rendering. Exercise controls through their accessible names. Observe what a person can see, focus or change.

For an overflowing menu, constrain its parent, open from the keyboard, inspect clipping, select an item and check where focus returns. Use a real browser for geometry and pointer behavior. DOM emulators cannot demonstrate clipping.

If a cold mount fails, inspect module loading, stylesheet availability and remounts before adding waits. Scope spies and timers to the mount. Dispose listeners, restore globals and unmount even when setup or an assertion fails. Run the neighboring case to catch contamination.
