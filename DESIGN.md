# Recipes: Design Spec

Status: **approved 2026-12-12**. This is a fresh rebuild of recipes.harris-schneiderman.com. Only the recipe data and three photos carry over from the 2018 Parcel + MUI app.

## 1. Decisions at a glance

| Area | Decision |
|---|---|
| Audience | Public but personal: an indexable personal cookbook, with no ads, comments or blog filler |
| Stack | **Astro 7** (static output) + React 19 islands + TypeScript + Tailwind CSS v4 |
| Hosting | Netlify: push to `master` deploys, PRs get deploy previews, `_redirects` maps the old URLs |
| Content | One Markdown file per recipe: YAML frontmatter for structured data, body for notes. Validated by Zod |
| Adding recipes | **Local-only admin GUI** (`npm run admin`), which is never part of the production build |
| Look | Bold and warm: heavy Fraunces display type, chunky rounded cards, color blocks. Warm neutrals + one paprika accent. Light and dark themes |
| Accessibility | WCAG 2.2 AA minimum. axe-core run with Playwright on every template, in both themes, plus a manual keyboard/SR pass |
| SEO | schema.org `Recipe` JSON-LD on every recipe page, plus sitemap, canonical URLs and OG images (the hero photo, or a generated color-block card) |

Why Astro over Next static export: Content Collections give Zod-validated Markdown that fails the build with readable errors. `astro:assets` produces AVIF/WebP with intrinsic sizes without a custom loader. Pages ship **zero JS** apart from the interactive islands.

Out of scope (not picked): unit conversion, print view, free-form tag pages, step photos. The old site's "Request Recipe Addition" `mailto:` button is **not** ported, and there's no contact, request or submission feature of any kind.

## 2. Information architecture

```
/                          Home: search + facet filters + card grid
/recipes/<slug>/           Recipe page
/recipes/<slug>/#cook      Cook mode (opens the dialog; deep-linkable)
/about/                    Short "about this cookbook" page
/404                       Not found, with search
/sitemap-index.xml, /robots.txt
```

- Filter state syncs to the query string (`/?course=main&protein=pork&q=rib`), so filtered views can be shared and bookmarked.
- Facets are fields on each recipe, not tags:
  - `course`: one of main, side, sauce, rub, breakfast, dessert, drink, snack
  - `cuisine`: one value
  - `protein`: optional, one or more values
  - `equipment`: zero or more values (`breville-smart-oven`, `pressure-cooker`, `slow-cooker`, …)

  The allowed values live in `src/content/facets.ts`. An unknown value fails validation and the error suggests the nearest allowed one ("did you mean pressure-cooker?"). Adding a new value is a one-line change.
- `keywords` are free-form, search-only words (`ribs`, `low-and-slow`). They feed search and JSON-LD `keywords` and have no pages of their own.
- **Old URL redirects:** the old site used `/Nonnas-Croquettes`-style paths. `_redirects` gets one 301 per migrated recipe, e.g. `/Nonnas-Croquettes  /recipes/nonnas-croquettes/  301`. The old SPA catch-all is removed, so real 404s return a 404 status.

## 3. Content model

### 3.1 Files

```
src/content/recipes/
  st-louis-ribs-breville/
    index.md          ← the recipe (folder name = slug)
    hero.jpg          ← optional photo, optimized at build time
  korean-beef/
    index.md
src/content/facets.ts  ← allowed course/cuisine/protein/equipment values
```

Each recipe gets its own folder so its photo can sit next to it.

### 3.2 Schema (Zod, in `src/content/schema.ts`; shared by the site build, `npm run validate` and the admin)

```ts
Recipe {
  title: string                      // "St. Louis Ribs"
  subtitle?: string                  // "in the Breville Smart Oven Air Fryer Pro"
  description: string                // one or two sentences; used for meta, cards and JSON-LD (max 200 chars)
  servings: number                   // integer base yield, used by the scaler
  yieldLabel?: string                // "servings" (default) | "cups" | "jars"…
  time: {
    prep?: Duration                  // "20m"
    cook?: Duration | DurationRange  // "3h30m-4h30m"
    total: Duration | DurationRange  // "4h-5h"  (required: it's shown on cards)
  }
  heat?: { method: string, temp: Temperature }   // { method: "Bake", temp: "275F" }: shown in the hero
  course: Course
  cuisine?: Cuisine
  protein?: Protein[]
  equipment?: Equipment[]
  keywords?: string[]
  image?: { src: "./hero.jpg", alt: string }     // alt is required whenever there's an image ("" is allowed only with decorative: true)
  source?: { name: string, url?: url }           // credit for adapted recipes
  added: date                        // set by the admin; used for "Newest" sort and JSON-LD datePublished
  updated?: date
  ingredients: IngredientList
  steps: Step[]                      // min 1
}

IngredientList = Ingredient[] | { group: string, items: Ingredient[] }[]   // flat, or grouped ("Meatballs", "Sauce")

Ingredient {
  qty?: Quantity                     // 1 | 0.5 | "1/2" | "1 1/2" | "3-5"  (ranges scale both ends)
  unit?: string                      // "tbsp", "cup", "rack", "clove"… free text, singular; plural handled on display
  item: string                       // "yellow mustard or oil"
  note?: string                      // "as a binder", "enough to coat both sides"
  optional?: boolean
  recipe?: Slug                      // links to another recipe; the build fails if the slug doesn't exist
  scale?: boolean                    // default true; false for "to taste" style lines
}

Step {
  title?: string                     // "Prep the rack."
  text: string                       // inline Markdown (bold, italic, links) only
  optional?: boolean
  timer?: { duration: Duration, label?: string }   // label defaults to step title
  doneness?: {
    temp?: Temperature | TemperatureRange          // "165F-170F" | "195F-203F"
    where?: string                                  // "internal, thickest meat between bones"
    cues?: string[]                                 // sensory tests
  }
}

Duration        = /^(\d+h)?(\d+m)?$/ (at least one part), e.g. 30m, 2h, 2h30m
DurationRange   = "<Duration>-<Duration>"
Temperature     = /^\d+(F|C)$/   ; TemperatureRange = "<Temp>-<Temp>"
```

The **Markdown body** holds free-form **Notes**. It renders after the steps under a "Notes" heading, and may use paragraphs, lists and links.

Validation errors are written for a person, with the file and the path to the bad field:

```
✖ src/content/recipes/st-louis-ribs-breville/index.md
  steps[3].timer.duration: "2.5 hr" isn't a duration. Use forms like 30m, 2h, 2h30m.
  equipment[0]: "breville" isn't a known equipment value. Did you mean "breville-smart-oven"?
    (Add new values in src/content/facets.ts.)
```

These errors fail `astro build`, `npm run validate` (also run in the pre-commit hook and CI) and the admin's Save button, which shows them inline next to the field.

### 3.3 Seed recipe (reference example)

```yaml
---
title: St. Louis Ribs
subtitle: in the Breville Smart Oven Air Fryer Pro
description: Low and slow at 275°F on Bake, cooked to temperature and tenderness rather than a set time.
servings: 3
time: { total: 4h-5h, cook: 3h30m-4h30m, prep: 30m }
heat: { method: Bake, temp: 275F }
course: main
cuisine: american
protein: [pork]
equipment: [breville-smart-oven]
keywords: [ribs, low-and-slow, bbq]
added: 2026-12-12
ingredients:
  - { qty: 1, unit: rack, item: St. Louis–style spare ribs }
  - { item: dry rub, note: enough to coat both sides, scale: false }   # becomes `recipe: dry-rub` once that recipe exists
  - { qty: 1, unit: tbsp, item: yellow mustard or oil, note: as a binder, optional: true }
  - { qty: 2, unit: tbsp, item: apple juice or cider vinegar, note: for wrapping, optional: true }
  - { qty: 1/2, unit: cup, item: BBQ sauce, note: for glazing, optional: true }
steps:
  - title: Prep the rack.
    text: Pat the ribs dry. Pull the membrane off the bone side, using a paper towel for grip, and trim any loose flaps of fat. Cut the rack in half between two bones so both halves fit in the roasting pan.
  - title: Season.
    text: Rub on the binder if using, then coat both sides with dry rub. Leave at room temperature while the oven heats, or refrigerate uncovered overnight.
    timer: { duration: 30m }
  - title: Set up the oven.
    text: Wire rack in the position the door guide marks for Bake (lower-middle). **Bake, 275°F, convection off.** Put a folded towel on the counter edge below the door to catch drips.
  - title: Cook unwrapped.
    text: Meat-side up on the roasting pan insert (not the air fryer basket). Start checking at 2 hours.
    timer: { duration: 2h30m }
    doneness:
      temp: 165F-170F
      where: internal
      cues: [Bark is set and dark, Rub doesn't smear when touched]
  - title: Wrap.
    optional: true
    text: Lay each half on heavy foil, add a splash of apple juice or vinegar, seal tightly, and put back on the pan. Measure the temperature in the thickest meat between two bones, keeping the probe off the bone.
    timer: { duration: 1h }
  - title: Cook to tender.
    text: Use both tests, because a probe reading alone can mislead on ribs. Allow about 3.5–4.5 hours total.
    doneness:
      temp: 195F-203F
      where: internal, thickest meat between two bones
      cues: [Probe slides in with almost no resistance, Rack bends and the surface cracks when you lift one end]
  - title: Sauce and set.
    optional: true
    text: Unwrap, brush with BBQ sauce, and cook uncovered until the glaze turns tacky. For char, **Broil** for the final 2–3 minutes and watch closely.
    timer: { duration: 15m }
  - title: Rest and slice.
    text: Rest loosely tented, then slice between the bones.
    timer: { duration: 10m }
---

Use the **enamel roasting pan**, not the air fryer basket, because the fat drips and smokes in the basket.

Leave convection off the first time. With convection on, it firms up the bark but cooks faster, so check 30–45 minutes sooner.
```

### 3.4 Migrating the 15 existing recipes

A one-off script, `scripts/migrate-legacy.ts`, reads the old `src/recipes.js` and does the following:

- parses ingredient strings and `{amount, value}` objects into `qty`/`unit`/`item`/`note`, using the same parser as the admin's paste box
- converts `{type:'heading'}` markers into groups
- splits "Title: body" directions into `title` and `text`
- maps the old tags to facets (`pressure cooker` → equipment, `italian` → cuisine…)
- decodes `&deg;`
- copies the three photos into the recipe folders

Every migrated recipe gets `added: 2018-12-25` and is reviewed once in the admin, because `servings` and `time.total` are missing from all of them. Those get a best guess, and I'll list them for you to correct. The old `src/` and the Parcel tooling are deleted afterwards (git history keeps them).

## 4. Page wireframes

### 4.1 Home: `/`

```
┌───────────────────────────────────────────────────────────────┐
│ [Skip to recipes]                                             │
│ HARRIS COOKS.                                 About   [◐ Theme]│  <header> + <nav aria-label="Site">
├───────────────────────────────────────────────────────────────┤
│                                                               │
│  Recipes I actually make.                                     │  <h1> (Fraunces 900, display size)
│                                                               │
│  ╭───────────────────────────────────────────────╮            │  <search> landmark
│  │ Search recipes            [ribs________]     │            │  visible <label>, type="search"
│  ╰───────────────────────────────────────────────╯            │
│  Course   (Main) (Side) (Sauce) (Rub) …                       │  each facet = <fieldset><legend>
│  Protein  (Pork) (Beef) (Chicken) …                           │  chips = native checkboxes styled as pills
│  Equipment (Breville) (Pressure cooker) (Slow cooker)         │
│  Sort [Newest ▾]                                  [Clear all] │  <select>: Newest | A–Z | Quickest
│                                                               │
│  12 recipes                                                   │  status region (polite): "4 recipes match"
│                                                               │
│  ALL RECIPES                                                  │  <h2> ("Matching recipes" while filtering)
│  (same card grid: 1 col <640px, 2 cols, 3 cols ≥1024px)       │  <ul role="list"> of <li><article>
└───────────────────────────────────────────────────────────────┘
```

- Each card is an `<article>` whose `<h3>` contains the only link, stretched to cover the whole card with a pseudo-element. That gives one tab stop per card and the link name is just the title. Metadata uses a `<dl>`-style visually-hidden-label pattern: "Total time 4 to 5 hours".
- Photo-less cards get a **typographic color block**: the title is set huge in Fraunces on one of three block colors, chosen deterministically from the slug. It's decorative, so the real title is repeated below and the block is `aria-hidden`.
- Without JS, every recipe shows and the filter UI is hidden (`<noscript>`-safe). With JS, filtering is instant on the client, using a JSON index (~5 KB) generated at build time.

### 4.2 Recipe page: `/recipes/<slug>/`

Desktop (≥1024px):

```
┌──────────────────────────────────────────────────────────────────┐
│ HARRIS COOKS.                         About   [◐ Theme]          │
│ ‹ All recipes                                                     │  breadcrumb <nav aria-label="Breadcrumb">
├──────────────────────────────────────────────────────────────────┤
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
│ ▓ MAIN · PORK · BREVILLE                        ┌───────────────┐▓ │  hero: color block + photo (if any)
│ ▓ St. Louis Ribs                                │   [photo]     │▓ │  <h1>
│ ▓ in the Breville Smart Oven Air Fryer Pro      │               │▓ │  subtitle in <p>, not a heading
│ ▓ Low and slow at 275°F on Bake…                └───────────────┘▓ │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
│  ╭────────╮ ╭──────────╮ ╭───────────╮ ╭─────────────────────╮    │  <dl> of facts
│  │ TOTAL  │ │ HEAT     │ │ DONE AT   │ │ SERVES              │    │
│  │ 4–5 hr │ │ Bake     │ │ 195–203°F │ │ [−]  3  [+]         │    │  scaler (island)
│  │        │ │ 275°F    │ │ (91–95°C) │ │                     │    │
│  ╰────────╯ ╰──────────╯ ╰───────────╯ ╰─────────────────────╯    │
│  [▶ Start cook mode]   [☐ Keep screen on]   [Reset checkmarks]    │
├────────────────────────┬─────────────────────────────────────────┤
│ INGREDIENTS        h2  │ STEPS                               h2  │
│ (sticky, own scroll)   │ <ol>                                     │
│ <ul>                   │ ① Prep the rack.                    ☐   │  each step: <li>, title in <strong>
│ ☐ 1 rack St. Louis–    │    Pat the ribs dry…                     │  "Done" checkbox per step
│   style spare ribs     │ ② Season.                           ☐   │
│ ☐ dry rub              │    Rub on the binder…                    │
│   enough to coat…      │    ╭ Timer: Season ── 30:00 [▶ Start] ╮  │  timer (island)
│ ☐ 1 tbsp yellow        │ ③ Set up the oven.                  ☐   │
│   mustard or oil       │ ④ Cook unwrapped.                   ☐   │
│   OPTIONAL · as binder │    ┌ 🌡 DONE AT 165–170°F (74–77°C)┐   │  doneness callout
│ ☐ 2 tbsp apple juice…  │    │ internal                     │   │
│   OPTIONAL · wrapping  │    │ • Bark is set and dark       │   │
│ ☐ ½ cup BBQ sauce      │    │ • Rub doesn't smear          │   │
│   OPTIONAL · glazing   │    └──────────────────────────────┘   │
│                        │ ⑤ Wrap.  OPTIONAL                   ☐   │
│                        │ …                                        │
│                        │ NOTES                               h2  │
│                        │ Use the enamel roasting pan…            │
│                        │ Adapted from … / Added Dec 2026          │
└────────────────────────┴─────────────────────────────────────────┘
```

Mobile (<1024px): everything stacks as hero → facts → actions → ingredients → steps → notes. A "Jump to steps" link sits above the ingredients, and the ingredients aren't sticky.

Heading order: `h1` title, then `h2` Ingredients (`h3` for each group name), then `h2` Steps, then `h2` Notes. Step titles are inline `<strong>`, not headings, so the outline stays short.

### 4.3 Cook mode (dialog)

```
┌──────────────────────────────────────────────────────────┐
│ St. Louis Ribs — Cook mode                  [✕ Exit]     │  native <dialog> via showModal(), full-screen
│ Step 4 of 8                       [☐ Keep screen on]     │  focus goes to the step heading on open
│ ────────────────────────────────────────────────────────  │
│  Cook unwrapped.                                         │  <h2>, large type (clamp to ~2.5rem)
│  Meat-side up on the roasting pan insert…                │
│  ┌ 🌡 DONE AT 165–170°F ┐                                │
│  ╭ Timer ── 2:30:00  [▶ Start] [Reset] ╮                 │  shares state with the page timers
│                                                          │
│  [Ingredients ▾]  (disclosure; full scaled list)         │
│                                                          │
│  [← Previous step]                    [Next step →]      │  ←/→ keys also work; Esc exits
└──────────────────────────────────────────────────────────┘
```

Cook mode turns the wake lock on by default. The toggle is visible and it re-acquires the lock after `visibilitychange`. Cook mode shows the **whole** ingredient list behind a disclosure rather than per-step ingredients, because per-step mapping would add a field to every step and slow down adding recipes.

### 4.4 About and 404

About is a single column of prose. The 404 page has an `h1` "Not found", a search box that submits to `/?q=` and a link home.

### 4.5 Admin (local only): `npm run admin` → `http://127.0.0.1:4322`

```
┌──────────────────────────────────────────────────────────────────────┐
│ Recipe admin (local)        [+ New recipe]                            │
├──────────────┬───────────────────────────────────┬───────────────────┤
│ RECIPES      │ EDIT: St. Louis Ribs               │ PREVIEW           │
│ [filter___]  │ ┌ Errors (2) ───────────────────┐ │ (the real         │
│ • Beef tacos │ │ • Step 4 timer: "2.5 hr" …link│ │  RecipePage React │
│ • Chili      │ └───────────────────────────────┘ │  component, live) │
│ ▸ St. Louis… │ Title [______] Subtitle [______]  │                   │
│ • …          │ Description [_______________]     │                   │
│              │ Serves [3]  Total [4h-5h] …       │                   │
│              │ Course (•Main) Protein [☑Pork] …  │                   │
│              │ Photo [Drop or choose…] Alt [___] │                   │
│              │ ── Ingredients ─────────────────  │                   │
│              │ [Paste a list to parse…        ]  │  textarea + Parse │
│              │ ⣿ [1][tbsp][mustard][binder]☑opt [↑][↓][✕]           │
│              │ [+ Ingredient] [+ Group]          │                   │
│              │ ── Steps ───────────────────────  │                   │
│              │ [Paste steps to parse…         ]  │                   │
│              │ ⣿ 1 Title[__] Text[____] Timer[__] Done-at[__] [↑][↓][✕]│
│              │ ── Notes (Markdown) ────────────  │                   │
│              │ [Save]  [Save & commit]  [Delete…]│                   │
└──────────────┴───────────────────────────────────┴───────────────────┘
```

- **Never ships:** the admin is a separate Vite app in `admin/` with its own `vite.config.ts`. The file-writing API is Vite dev-server middleware bound to `127.0.0.1` only, and it rejects requests whose `Origin`/`Host` isn't `127.0.0.1:4322` (a DNS-rebinding guard). Astro never sees `admin/`, and a build check fails if `dist/` contains any admin path.
- **Paste-to-parse:**
  - Ingredient lines like `1 1/2 cups (190g) flour, sifted (optional)` become `{qty:"1 1/2", unit:"cup", item:"flour", note:"190g; sifted", optional:true}`.
  - Steps split on blank lines or numbering, and `Title: body` / `**Title.** body` become title + text.
  - `(Timer: 30 min)` becomes a timer, and `NNN–NNN°F internal` becomes a doneness temperature.
  - Parsed rows are **added for review** and never silently replace existing ones.
- **Reorder:** rows sit in a dragon-drop list (grab handle = `<button aria-label="Reorder: 1 tbsp yellow mustard">`, Space/arrows/Space, Esc cancels). Each row also has Move up and Move down buttons (WCAG 2.5.7) with Alt+↑/↓ shortcuts. All moves announce "Yellow mustard moved to position 2 of 5".
- **Save:** the API validates with the shared Zod schema. If it fails, focus moves to an error summary whose links jump to the fields, and each field gets `aria-invalid` and `aria-describedby`. If it passes, the API writes `index.md`, keeping the key order stable so diffs stay clean. **Save & commit** also runs `git add <recipe folder> && git commit -m "recipe: add St. Louis Ribs"` (or `update`/`delete`) and shows the hash. It never pushes.
- **Photo:** drop or choose a file. It's saved as `hero.<ext>` in the recipe folder, resized to a maximum of 2400px on the long edge with sharp. Alt text is required before Save.
- **Delete:** a confirm dialog naming the recipe moves the folder out with `git rm`, which history can recover.
- **Slug:** generated from the title when the recipe is created, then frozen. Renaming the title doesn't change the URL. Changing the slug is a separate explicit action, which adds a redirect line.

Target time for a typical add: paste a source → Parse → fix 2–3 fields → Save & commit, in **under 2 minutes**.

## 5. Design tokens

All defined as CSS custom properties in `src/styles/tokens.css` and exposed to Tailwind v4 via `@theme`. Dark values apply under `prefers-color-scheme: dark` unless the user picks a theme, which sets `[data-theme]` and is stored in `localStorage` with a no-flash inline script.

### 5.1 Color

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FBF5EC` | `#16110D` | page |
| `--surface` | `#F3E8D8` | `#221A14` | cards, fact tiles, sidebar |
| `--raised` | `#FFFDF9` | `#2B221B` | inputs, dialog |
| `--ink` | `#1F1914` | `#F5ECE0` | body text |
| `--muted` | `#5E5247` | `#BFAF9C` | secondary text |
| `--accent` | `#B03A17` | `#FF8A5B` | links, focus ring, primary buttons, optional badge |
| `--accent-ink` | `#FFF8F0` | `#1F120B` | text on accent |
| `--border` | `#8A7A6A` | `#8C7B69` | input and control borders (non-text UI) |
| `--block-1` / ink | `#B03A17` / `#FFF8F0` | `#C2461F` / `#FFF8F0` | hero and photo-less card blocks |
| `--block-2` / ink | `#2A211B` / `#FFF8F0` | `#3A2E25` / `#FFF8F0` | |
| `--block-3` / ink | `#E9D3B4` / `#1F1914` | `#E9D3B4` / `#1F1914` | |

Measured contrast (must stay true; a unit test asserts it):

| Pair | Light | Dark | Required |
|---|---|---|---|
| ink / bg, surface, raised | 16.1 / 14.4 / 17.1 | 16.0 / 14.7 / 13.3 | 4.5 |
| muted / bg, surface, raised | 7.0 / 6.3 / 7.5 | 8.8 / 8.0 / 7.3 | 4.5 |
| accent / bg, surface, raised | 5.6 / 5.0 / 6.0 | 8.1 / 7.4 / 6.7 | 4.5 (accent is used as text) |
| accent-ink / accent | 5.8 | 7.9 | 4.5 |
| border / bg, surface, raised | 3.8 / 3.4 / 4.1 | 4.6 / 4.2 / 3.8 | 3.0 |
| block text (1 / 2 / 3) | 5.8 / 15.0 / 12.0 | 4.8 / 12.5 / 12.0 | 4.5 |

State is never shown by color alone: checked ingredients get a strikethrough and a check glyph, optional items have a text badge, and errors have an icon and text.

### 5.2 Typography

- **Display:** Fraunces Variable (self-hosted, subset to Latin), weights 600–900, `SOFT 50–100`, `opsz` auto.
- **Text/UI:** Inter Variable (self-hosted), `font-feature-settings: "tnum"` for quantities and timers.
- Both are preloaded, with `font-display: swap` and metric-matched fallbacks (`size-adjust`) to avoid layout shift.

| Token | Size | Line height | Use |
|---|---|---|---|
| `--text-xs` | 0.8125rem | 1.4 | badges, eyebrow (uppercase, +0.08em tracking) |
| `--text-sm` | 0.9375rem | 1.5 | metadata, notes captions |
| `--text-base` | 1.0625rem (17px) | 1.6 | body, ingredients, steps |
| `--text-lg` | 1.25rem | 1.5 | step titles, fact values |
| `--text-xl` | 1.5625rem | 1.3 | h3, card titles (Fraunces 700) |
| `--text-2xl` | clamp(1.75rem, 3vw, 2.25rem) | 1.15 | h2 (Fraunces 800) |
| `--text-display` | clamp(2.75rem, 8vw, 5.5rem) | 0.95 | h1, color-block titles (Fraunces 900, −0.02em) |

Text resizes to 200% without loss and reflows at 320 CSS px (WCAG 1.4.4, 1.4.10). The body measure is capped at about 68ch.

### 5.3 Space, shape, motion

- Spacing uses a 4px base: `--space-1` (0.25rem) through `--space-16` (4rem). Section rhythm is `--space-12`.
- Radius: `--radius-card` 1.5rem, `--radius-control` 0.75rem, `--radius-pill` 999px.
- Elevation: a single soft shadow, used on raised cards and the dialog. In dark mode a 1px border replaces it.
- **Focus:** `outline: 3px solid var(--accent); outline-offset: 3px` on `:focus-visible`, never removed. It's at least 3:1 against every background above, and it isn't clipped by `overflow` (WCAG 2.4.7, 2.4.11, 2.4.13 spirit).
- Targets are at least 44×44px for the scaler, checkboxes (the label is the target), timer buttons and chips, which exceeds WCAG 2.5.8.
- Motion is limited to card hover lift (translateY −2px), the checkoff strikethrough draw and the timer-done pulse. All of it is gated behind `@media (prefers-reduced-motion: no-preference)`, and nothing auto-plays.

## 6. Components

**Site (Astro unless marked ⚛ for a React island):**

| Component | Notes |
|---|---|
| `BaseLayout` | landmarks (`header`, `nav`, `main#main`, `footer`), skip link, theme script, meta/OG |
| `ThemeToggle` ⚛ | a button group with System / Light / Dark options, `aria-pressed` |
| `RecipeCard` | photo or ColorBlock, stretched-link title, meta |
| `ColorBlock` | decorative typographic block, `aria-hidden` |
| `RecipeBrowser` ⚛ | search + facet fieldsets + sort + results count (`role="status"`) + grid; syncs with the URL |
| `RecipeHero`, `FactList` | `<dl>` of total time, heat, done-at and serves |
| `ServingScaler` ⚛ | − / number input / + with explicit labels ("Decrease servings"). Announces "Scaled to 6 servings. Ingredient amounts updated." through a polite status region, **debounced**, and doesn't announce every amount |
| `IngredientList` ⚛ | real `<ul>`s per group, each line a `<label>` + checkbox. Checked state is saved in `localStorage` per recipe. Fractions display as ½ ⅓ ¼ with the full text in the accessible name ("one half cup") |
| `StepList` ⚛ | `<ol>`, a "Mark step done" checkbox per step |
| `StepTimer` ⚛ | a `role="timer"` display (not live, so it doesn't chatter), Start/Pause/Reset buttons with names that include the step ("Start Season timer, 30 minutes"). Announces start, a 1-minute warning and **"Season timer done"** through an assertive region, plus a chime and vibration. *As built:* `Notification` was left out, because it needs a permission prompt for little gain while the page is open. Multiple timers can run at once; a floating "Running timers" tray lists them with a jump link |
| `DonenessCallout` | a plain `<div>` inside the step (*as built:* not an `<aside>`, so it doesn't add a landmark per step) with °F and (°C) |
| `WakeLockToggle` ⚛ | a checkbox labelled "Keep screen on". It's hidden if the API is unsupported, re-acquires on visibility change, and shows its state in text |
| `CookMode` ⚛ | native `<dialog>`, a focus trap via `showModal`, focus restored on close, ←/→ and Esc keys, a "Step n of N" status |
| `RecipeJsonLd` | schema.org `Recipe` (below) |
| `OptionalBadge` | visible "Optional" text, included in the accessible name |

All recipe-body components are React (rendered to static HTML by Astro, hydrated with `client:idle` only where interactive), so the admin's live preview reuses exactly the same components.

**JSON-LD mapping:**
- `name`, `description`, `image` (generated widths)
- `recipeYield` ("3 servings")
- `prepTime`/`cookTime`/`totalTime` as ISO 8601; ranges use the lower bound
- `recipeCategory` from course, `recipeCuisine`, `keywords`
- `recipeIngredient` as plain strings, with "(optional)" appended
- `recipeInstructions` as `HowToStep`s with `name`, `text` and `url: #step-n`
- `author` Person, `datePublished`/`dateModified`

It's validated in tests against the required and recommended Google fields.

**Admin (React, `admin/`):** `RecipeListNav`, `RecipeForm`, `FacetFields`, `IngredientEditor`, `StepEditor`, `PasteParser`, `DragonList` (dragon-drop wrapper + move buttons + announcements), `PhotoDrop`, `ErrorSummary`, `ConfirmDialog`, `PreviewPane`.

## 7. Adding a recipe (workflow)

```
npm run admin                 # opens http://127.0.0.1:4322
→ [+ New recipe] → paste ingredients → [Parse] → paste method → [Parse]
→ fill title / serves / total time / course → (drop photo + alt)
→ [Save & commit]             # validated, written to src/content/recipes/<slug>/index.md, committed
git push                      # Netlify builds and deploys
```

Editing by hand is still first-class: open `index.md`, edit, then run `npm run validate` (the pre-commit hook runs it too). `ADDING-RECIPES.md` documents both routes, the field reference and the error messages.

## 8. Quality gates

| Check | Tool | Runs |
|---|---|---|
| Schema validation | `npm run validate` (Zod, shared schema) | pre-commit, CI, `astro build` |
| Types and lint | `astro check`, ESLint + `eslint-plugin-jsx-a11y` | CI |
| Unit | Vitest: quantity parser/scaler, fraction formatting, duration/temperature parsing, paste parser, contrast table, JSON-LD shape | CI |
| Accessibility | Playwright + `@axe-core/playwright` (WCAG 2.2 A/AA tags) on: home (default, filtered, no results), recipe with photo, recipe without photo, recipe with grouped ingredients, cook mode open, timer running, 404, about, and admin (list, edit with errors, confirm dialog). Each runs in **light and dark** and at 320px and 1280px | CI; zero violations required |
| Keyboard flows | Playwright: tab order on the recipe page, scaler via keyboard, timer start/pause, cook mode open/step/Esc and focus return, admin reorder with dragon-drop keys and move buttons | CI |
| Performance | Lighthouse CI on home + recipe (mobile): Perf ≥ 95, CLS < 0.05, recipe page JS < 40 KB gz | CI |

> **As built:** the recipe page ships about 81 KB of gzipped JS. About 66 KB of that is the React 19 client, loaded `client:idle` so it doesn't block rendering. Meeting the 40 KB budget would mean switching the islands to Preact (`@astrojs/preact` with `compat`), which would likely bring it to about 25–30 KB with few or no code changes (not yet measured). This is an open decision. Lighthouse CI isn't wired up yet.
| Manual | Keyboard-only and VoiceOver (macOS Safari) passes on the recipe page and admin, with findings logged in `docs/a11y-manual-pass.md` | before launch |
| Admin isolation | `dist/` scanned for `admin`/write-API strings | `postbuild` |

## 9. Build plan (Phase 4)

1. Scaffold Astro + React + Tailwind v4 + TS, tokens and fonts.
2. Content schema, validator with friendly errors, and the seed ribs recipe, plus `npm run validate`.
3. Layouts: BaseLayout, home grid, recipe page (static), JSON-LD, about, 404.
4. Islands: scaler, checkoff, timers, wake lock, cook mode, browser/filters, theme.
5. Migrate the 15 legacy recipes and 3 photos, add redirects, remove the old app.
6. Admin GUI: CRUD, paste parser, dragon-drop reorder, preview, photo, commit.
7. Tests: axe and keyboard Playwright suites, unit tests, Lighthouse. Fix everything they find. Then a manual SR/keyboard pass.
8. `ADDING-RECIPES.md`, README, Netlify config. Time a real recipe add end to end.
