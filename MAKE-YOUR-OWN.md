# Make your own recipe site

This site is meant to be copied. Fork it, swap in your name and your recipes, connect Netlify, and you'll have your own fast, accessible cookbook. It includes:

- a serving scaler, checkoffs, step timers and cook mode
- a local admin for adding recipes
- Google-friendly recipe data

Hosting is free on Netlify's starter plan. Expect about an hour, most of it spent on your recipes.

## What you need

- A [GitHub](https://github.com) account and [Node.js 24+](https://nodejs.org)
- A [Netlify](https://www.netlify.com) account (sign in with GitHub)
- Optional: [Claude Code](https://claude.com/claude-code) or another coding assistant to do the busywork in step 3
- Optional: your own domain

## 1. Fork and run it

Fork this repo on GitHub (**Fork** at the top right), then:

```bash
git clone https://github.com/<you>/<your-fork>.git
cd <your-fork>
npm install
npm run dev     # the site at http://localhost:4321
npm run admin   # the recipe editor at http://127.0.0.1:4322 (local only, never deployed)
```

## 2. Make it yours

These are the only places with my name or URL in them:

| File | What to change |
|---|---|
| `astro.config.mjs` | `site:` → your URL. Netlify gives you `https://<name>.netlify.app` until you add a domain. |
| `public/robots.txt` | the sitemap URL |
| `src/layouts/BaseLayout.astro` | `SITE_NAME`, the header wordmark (text and `aria-label`), and the footer line |
| `src/pages/index.astro` | the page title, description and the headline ("Recipes I actually make.") |
| `src/pages/about.astro` | write your own |
| `src/lib/jsonld.ts` | `AUTHOR`: your name and URL. Google shows it on recipe results. |
| `public/og-default.png` | the 1200×630 image shown when a link is shared |
| `public/favicon.svg` | the tab icon |
| `public/_redirects` | **delete its contents.** They redirect my old site's URLs. |
| `package.json` | `name` |
| `src/lib/site.ts` | `REPO_URL`: your fork. It drives the "make your own" notice (`src/components/ForkNotice.astro`), the footer link, and the About page's "open an issue" link. |

Colors and fonts live in `src/styles/global.css` (the `:root` tokens). If you change colors, run `npm test`: it checks every text/background pair still meets WCAG contrast in light and dark.

To change the filter values (cuisines, equipment and so on), edit `src/content/facets.ts`.

## 3. Seed your recipes

Each recipe is one file at `src/content/recipes/<slug>/index.md`, with an optional `hero.jpg` beside it.

The quickest way in is the admin. Run `npm run admin`, choose **+ New recipe**, and paste the ingredient and step lists from wherever your recipe lives. The parser turns them into structured rows for you to check. [ADDING-RECIPES.md](ADDING-RECIPES.md) has the walkthrough and the full field reference.

If you have a pile of recipes, let a coding assistant migrate them. Start Claude Code in the project folder and give it something like:

> I forked this recipe site to make my own. Read `ADDING-RECIPES.md`, `src/content/schema.ts` and `src/content/facets.ts` first.
>
> 1. Delete the existing recipes in `src/content/recipes/` except `st-louis-ribs-breville` (keep it until mine are in, then delete it too).
> 2. Convert my recipes into the same format. They're in `<path to a folder / export / doc>` *(or: pasted below)*. Keep my wording; don't invent amounts. Where servings or total time are missing, make a reasonable guess and list every guess for me to review at the end. Copy any photos as `hero.jpg` and write alt text for them. Add facet values to `facets.ts` if one of my recipes needs a new one.
> 3. Run `npm run validate` until it passes, then `npm run build`.
> 4. Personalize the site using the table in `MAKE-YOUR-OWN.md`: my name is `<name>`, my site will be at `<URL>`, and the site should be called `<site name>`.
> 5. Update the tests that refer to the old sample recipes, then run `npm test` and `npm run test:e2e` and fix anything that fails.

The validator is your safety net. `npm run build` refuses to build if any recipe has a typo'd field, a bad duration, or a photo with no alt text, and its error message says exactly which file and field to fix.

**About the tests:** the unit and end-to-end tests use the sample recipes, especially the ribs, carbonara and chili meatballs. When you remove those, point the tests at your own recipes (step 5 of the prompt does this) or delete the recipe-specific cases. Keep `tests/e2e/a11y.spec.ts`, which runs axe on every page template.

## 4. Deploy on Netlify

1. Commit and push your changes.
2. In Netlify, choose **Add new site**, then **Import an existing project**, then **GitHub**, and pick your fork.
3. Leave the build settings alone. `netlify.toml` already sets the build command (`npm run build`), the publish directory (`dist`) and Node 24, so click **Deploy**.
4. When it finishes, put the `https://<name>.netlify.app` URL in `astro.config.mjs` and `robots.txt` (if you haven't added a domain yet), then push again.

From then on, every push to your default branch deploys on its own in about a minute. Pull requests get preview URLs.

### Custom domain (optional)

In Netlify go to **Domain management**, then **Add a domain**. If your DNS is elsewhere, add the CNAME record Netlify shows you, usually `recipes` pointing to `<name>.netlify.app`. HTTPS is set up automatically. Then update `site:` in `astro.config.mjs` and the sitemap line in `robots.txt`, and push.

### Get found (optional)

Add the site to [Google Search Console](https://search.google.com/search-console) and submit `https://<your-site>/sitemap-index.xml`. Every recipe page already includes schema.org `Recipe` data. To check one, try Google's [Rich Results Test](https://search.google.com/test/rich-results).

## Day to day

```bash
npm run admin          # add or edit a recipe; "Save and commit" writes the file and commits it
git push               # Netlify deploys it
```

The admin is accessible too: everything works by keyboard and screen reader, including reordering ingredients and steps.

## Credits

Built with [Astro](https://astro.build), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com) and [dragon-drop](https://github.com/schne324/dragon-drop) (accessible drag and drop). Fonts: [Fraunces](https://fonts.google.com/specimen/Fraunces) and [Inter](https://rsms.me/inter/) (SIL Open Font License).
