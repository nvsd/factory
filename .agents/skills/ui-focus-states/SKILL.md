---
name: ui-focus-states
description: "Change keyboard navigation, shortcuts, overlays, focus visibility, scrolling or focus restoration."
---

# Follow focus through a complete action

Start outside the affected control. Navigate with Tab and Shift+Tab. In composite widgets check the expected arrow keys, Home and End. Verify the indicator remains visible against the background and inside clipped, sticky or scrolling containers.

For an overlay, try each supported combination of keyboard and pointer opening with Escape and pointer dismissal. Observe initial focus, traversal, dismissal and return. Keep focus inside a modal while it is open. For a nonmodal surface, preserve the intended route back to the page.

If the opener disappears, choose the next meaningful target, such as the adjacent row after deletion. When an update rerenders the editor, verify draft, selection and scroll survive.

If focus vanishes, inspect the active element before and after the transition. Distinguish a removed node, a hidden outline and a scroll jump. Forced CSS focus tests appearance only. Recheck with real input, zoom and forced colors where relevant.

- Forced colors (`forced-colors: active` / Windows High Contrast): never use `box-shadow` as the sole focus ring (stripped in forced colors) and never leave `outline: 2px solid transparent` at rest (becomes visible in forced colors).
- Ring geometry: prefer `-2px` inset rings inside `overflow-hidden` containers so indicators are never clipped; avoid unanchored `:has(> trigger:focus-visible)` selectors that trigger full-page Chrome restyles.
- Resiliency and overlays: rescue focus when a virtualized focused item unmounts, and verify the 4-case matrix (keyboard vs. pointer open × Escape vs. backdrop close).
