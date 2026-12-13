---
name: ui-rtl
description: "Support right-to-left interfaces, bidirectional user content, localized layouts and directional keyboard navigation."
---

# Test direction and content separately

Use the application's locale switch or set document direction in a disposable preview. Check both directions with the same data. Prefer logical properties for inline spacing, alignment and borders. Reserve physical coordinates for positions that must stay physical.

Try a mixed Arabic or Hebrew label, an English filename, digits, punctuation and a long URL. Isolate embedded values with appropriate bidi markup. For unknown user text consider automatic direction. Keep code and identifiers readable and verify copied text retains its intended order.

Check menus near both viewport edges, truncation, text selection, tabs, keyboard movement and directional icons. Mirror navigation arrows where direction expresses progression. Media controls and brand marks need deliberate review.

If a component alone looks correct, inspect inherited direction on portals and overlays. Verify a real locale too. Flipping CSS cannot establish translation quality. See [W3C direction guidance](https://www.w3.org/International/questions/qa-html-dir).

- Electron custom titlebars: mirror `titleBarOverlay` / `env(titlebar-area-*)` insets and `app-region: no-drag` controls in RTL.
- Isolate filenames, file paths, code identifiers and IDs in `<bdi dir="auto">` so bidirectional text never scrambles slashes or punctuation.
- Watch for negative `scrollLeft` coordinates in RTL scroll containers.
