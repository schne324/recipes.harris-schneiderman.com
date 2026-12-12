# Accessibility pass: recipe page (and admin)

Target: WCAG 2.2 AA. Pass date: 2026-12-12.

## What's automated (runs with `npm run test:e2e`)

- **axe-core** (WCAG 2.0/2.1/2.2 A+AA plus best-practice rules) on every template, in light and dark, at 320 px and 1280 px. That covers:
  - home: default, filtered, no results
  - recipe: with a photo, without one, with ingredient groups, scaled with a timer running and items checked
  - cook mode open, about, 404
  - admin: list, edit with live preview, validation errors, delete dialog

  Result: **0 violations**.
- Reflow: no horizontal scroll at 320 px. One h1 per page and no skipped heading levels. No animation under `prefers-reduced-motion`.
- Keyboard flows, all done with real key presses:
  - The skip link is the first tab stop and moves focus to `<main>`.
  - Scaler: +/− with Enter and Space. At the minimum, the − button stays focusable (`aria-disabled`, not `disabled`). The change is announced once, debounced.
  - Ingredient and step checkboxes work with Space and persist across a reload.
  - Timers: Start, then Pause, then Resume. Focus stays on the control as its name changes. The polite region announces start and pause; the assertive one announces "… timer done."
  - Cook mode: Enter opens it with focus on the step heading. ← and → change steps, and the change is announced from inside the dialog, because everything outside a modal dialog is inert. Esc closes it and returns focus to "Start cook mode." `#cook` opens it from a link.
  - Admin:
    - The error summary takes focus, and each link in it moves to its field (`aria-invalid` plus a described-by error).
    - Paste-to-parse announces how many rows it added.
    - Reordering works four ways: dragon-drop (Space, ↓, Space; Esc cancels), the Move buttons (the single-pointer alternative, WCAG 2.5.7), and Alt+↑/↓ from any field. Focus follows the item each time.
- Contrast: a unit test computes every token pair in both themes. Text is at least 4.5:1 and UI boundaries at least 3:1.

## Manual checks I did (keyboard + accessibility tree, Chrome)

| Check | Result |
|---|---|
| Tab order follows the visual order on the recipe page (header → breadcrumb → facts → scaler → actions → ingredients → steps → notes) | ✅ |
| Focus is always visible (3 px accent outline with offset, never clipped by the sticky sidebar) | ✅ |
| Lists are real lists; steps are an `<ol>` whose items carry a visible number and "Step n" for screen readers | ✅ |
| Optional ingredients and steps say "optional" in text, not by color alone | ✅ |
| Doneness reads as "Done at 195 to 203 degrees Fahrenheit, internal…", with the °C conversion shown visually | ✅ |
| Fractions keep the visible glyph (½) and add spoken text ("one half"), and ranges read "to" rather than "dash" | ✅ |
| Timer display is `role="timer"` and isn't live, so it doesn't chatter every second | ✅ |
| Wake lock toggle only appears where the API exists, and its state is announced | ✅ |
| Filter chips are real checkboxes in fieldsets with legends. Names include the count ("Chicken, 5 recipes"). | ✅ (fixed: Chrome had been computing "Chicken , 5") |
| Home header doesn't overflow at 320 px | ✅ (fixed: nav now wraps) |
| Admin preview iframe doesn't duplicate the admin's main, banner or region landmarks | ✅ (fixed) |
| Target size (2.5.8): every button is at least 44×44. Each checkbox's whole label row (at least 44 px tall) is its hit area. The breadcrumb is an inline text link, which is exempt. | ✅ |

## Still needs a human with a real screen reader

I can't drive VoiceOver or NVDA, so these haven't been heard yet. Each takes about 10 minutes:

1. **VoiceOver + Safari (macOS), recipe page.** Use the rotor's Headings, Landmarks and Form Controls lists and check the names are sensible. Start the 30-minute "Season" timer, move to another app tab, and come back. When it finishes you should hear "Season timer done" once, and the chime should play.
2. **VoiceOver + Safari (iOS), cook mode.** Swipe through a step, make sure "Next step" is reachable, and check that the screen stays awake.
3. **NVDA + Firefox (Windows).** Change the scaler with the number field, then confirm the single "Scaled to N servings" announcement and that the ingredient amounts read naturally ("1 and one half cups").
4. **Admin + VoiceOver.** Grab a step with Space, then listen to dragon-drop's announcements as you move it and drop it.

Write down anything odd here, along with the browser and AT versions.
