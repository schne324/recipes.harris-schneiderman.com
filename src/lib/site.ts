export const REPO_URL = 'https://github.com/schne324/recipes.harris-schneiderman.com';

/** Where the "make your own" notice and footer link point. */
export const GUIDE_URL = `${REPO_URL}/blob/master/MAKE-YOUR-OWN.md`;

/** New GitHub issue, prefilled for accessibility reports (About page). */
export const A11Y_ISSUE_URL = `${REPO_URL}/issues/new?${new URLSearchParams({
  title: 'Accessibility: ',
  body: [
    '**Page:** (link to the page)',
    '',
    "**What happened:** (what you tried to do, and what got in the way)",
    '',
    '**Browser and device:**',
    '',
    '**Assistive technology, if any:** (e.g. VoiceOver, NVDA, keyboard only, zoom)',
  ].join('\n'),
})}`;
