# recipes.harris-schneiderman.com

Personal recipe site. Static [Astro](https://astro.build) with small React islands, deployed on Netlify. The design and the decisions behind it are in [DESIGN.md](DESIGN.md).

**Want your own?** [MAKE-YOUR-OWN.md](MAKE-YOUR-OWN.md) covers forking it, seeding your recipes (with a ready-made prompt for a coding assistant) and deploying on Netlify.

## Adding a recipe

```bash
npm run admin
```

The full walkthrough and the field reference are in [ADDING-RECIPES.md](ADDING-RECIPES.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Site dev server at <http://localhost:4321> |
| `npm run admin` | Local recipe editor at <http://127.0.0.1:4322>. It writes to `src/content/recipes` and is never deployed. |
| `npm run validate` | Check every recipe file against the schema |
| `npm run build` | Validate, build to `dist/`, and check that no admin code shipped |
| `npm run preview` | Serve the built site |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright: keyboard flows plus axe-core on every template, in light and dark, at 320 and 1280 px. Run `npm run build` first. It uses your installed Chrome; set `PW_BUNDLED=1` after `npx playwright install chromium` to use Playwright's own browser instead. |
| `npm run check` | TypeScript and Astro diagnostics |

## Layout

```
src/content/recipes/<slug>/index.md   one recipe (+ optional hero.jpg)
src/content/schema.ts                 the schema shared by the build, validator and admin
src/content/facets.ts                 allowed course / cuisine / protein / equipment values
src/components/recipe/                recipe page island: scaler, checkoff, timers, cook mode
src/components/RecipeBrowser.tsx      home page search + filters
src/lib/                              quantities, durations, paste parser, JSON-LD, file I/O
admin/                                the local editor (Vite app + API middleware)
tests/unit, tests/e2e                 Vitest and Playwright
docs/a11y-manual-pass.md              manual keyboard / screen reader checklist and results
```

Accessibility target: WCAG 2.2 AA. The build fails on invalid recipes, and the e2e suite fails on any axe violation.
