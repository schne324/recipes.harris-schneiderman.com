# Adding a recipe

The fast path takes about two minutes, from a recipe on your screen to a committed file.

```bash
npm run admin
```

The admin opens at <http://127.0.0.1:4322>. It runs only on your machine and is never built or deployed.

1. Choose **+ New recipe**.
2. Fill in **Title**, **Description** (one or two sentences, 200 characters max), **Servings** and **Total time** (`45m`, `1h30m`, or a range like `4h-5h`).
3. Choose a **Course**, and optionally a cuisine, proteins and equipment.
4. **Ingredients:** open *Paste a list*, paste the source's ingredient list, and choose **Parse and add ingredients**. Check the rows. Tick **Optional** or **Don't scale** where they apply.
5. **Steps:** same idea, with *Paste steps* and then **Parse and add steps**. The parser picks up:
   - step titles like `**Sear.**` or `Sear:`
   - timers like `(Timer: 30 min)`
   - `(optional)` markers
   - doneness temperatures written with "internal" or "done at"
6. Optionally add a photo. Alt text is required unless you tick *decorative*.
7. Choose **Save and commit**. The admin validates the recipe, writes `src/content/recipes/<slug>/index.md`, and commits it as `recipe: add <Title>`. Push when you're ready; Netlify builds and deploys.

To reorder ingredients and steps:

- drag a row by its handle,
- or focus the handle and press <kbd>Space</kbd>, then <kbd>↑</kbd>/<kbd>↓</kbd>, then <kbd>Space</kbd> (<kbd>Esc</kbd> cancels),
- or use the **Move up/down** buttons,
- or press <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> from any field in the row.

If saving fails, an error summary appears at the top. Each item in it links to the field that needs fixing.

## Editing the file by hand

Every recipe is one Markdown file with YAML frontmatter:

```
src/content/recipes/<slug>/
  index.md      ← the recipe
  hero.jpg      ← optional photo (resized and converted to AVIF/WebP at build)
```

The folder name is the URL: `/recipes/<slug>/`. Use lowercase letters, numbers and hyphens.

Run `npm run validate` after editing by hand. `npm run build` runs it too, and the build fails on any problem with messages like:

```
src/content/recipes/st-louis-ribs-breville/index.md
  ✗ steps[3].timer.duration: "2.5 hr" isn't a duration or range. Use forms like 45m, 2h30m or 4h-5h (smaller first).
  ✗ course: "mian" isn't an allowed course. Did you mean "main"?
```

The admin and hand editing produce the same file. Saving in the admin rewrites it in a canonical order, so a hand-edited file can come back with a small formatting diff.

## Field reference

| Field | Required | Format / example |
|---|---|---|
| `title` | ✓ | `St. Louis Ribs` |
| `subtitle` | | `in the Breville Smart Oven Air Fryer Pro` |
| `description` | ✓ | 1–2 sentences, ≤ 200 characters. Used on cards and in search results. |
| `servings` | ✓ | whole number, the base for the scaler |
| `yieldLabel` | | replaces "servings" in the UI, e.g. `cups` |
| `time.total` | ✓ | `45m`, `2h30m`, or a range `4h-5h` |
| `time.prep`, `time.cook` | | same format |
| `heat` | | `{ method: Bake, temp: 275F }` (a temperature can be a range `375F-400F`) |
| `course` | ✓ | one of: main, side, sauce, rub, breakfast, dessert, drink, snack |
| `rotation` | | dinner planner: `everyday` (default for mains), `occasional` (picked less often) or `special` (never picked at random) |
| `cuisine` | | one of: american, bbq, italian, mexican, korean, thai, chinese, japanese, asian, greek, mediterranean, middleeastern, indian, french |
| `protein` | | list from: beef, pork, chicken, turkey, lamb, fish, shellfish, egg, tofu, beans, vegetarian |
| `equipment` | | list from: breville-smart-oven, pressure-cooker, slow-cooker, dutch-oven, grill, smoker, cast-iron, stand-mixer, blender, food-processor, deep-fryer |
| `keywords` | | free words that help search, e.g. `[ ribs, low-and-slow ]` (not shown as filters) |
| `image` | | `{ src: ./hero.jpg, alt: "What the photo shows" }` or `{ src: ./hero.jpg, decorative: true }` |
| `source` | | `{ name: Serious Eats, url: https://… }` |
| `added` | ✓ | `YYYY-MM-DD` (sets "newest" order) |
| `updated` | | `YYYY-MM-DD` |
| `ingredients` | ✓ | list, see below |
| `steps` | ✓ | list, see below |
| body (below `---`) | | notes, in Markdown |

To add a new course, cuisine, protein or equipment value, edit `src/content/facets.ts`.

### Ingredients

```yaml
ingredients:
  - { qty: 1, unit: rack, item: St. Louis–style spare ribs }
  - { qty: 1/2, unit: cup, item: BBQ sauce, note: for glazing, optional: true }
  - { item: dry rub, note: enough to coat both sides, scale: false }
  - { qty: 3-5, unit: drop, item: liquid smoke }
  - { qty: 1, unit: batch, item: garlic sauce, recipe: garlic-sauce }   # links to another recipe
  - group: For the sauce            # a sub-list with its own heading
    items:
      - { qty: 2, unit: tbsp, item: soy sauce }
```

- `qty` accepts `1`, `0.5`, `1/2`, `1 1/2`, `½` or a range `3-5`. A `unit` needs a `qty`.
- `scale: false` keeps the amount fixed when the serving size changes. Use it for "to taste" items, pan sizes and the like.

### Steps

```yaml
steps:
  - title: Season.                  # optional short title
    text: Coat both sides with rub.  # inline **bold**, *italic* and [links](https://…) work
    timer: { duration: 30m, label: Rest }   # label defaults to the title
  - title: Wrap.
    optional: true
    text: …
  - title: Cook to tender.
    text: …
    doneness:
      temp: 195F-203F
      where: internal, thickest meat between two bones
      cues:
        - Probe slides in with almost no resistance
```

A doneness block needs a `temp`, `cues`, or both. Write temperatures as `275F` or `135C`; the other scale is shown alongside automatically.
