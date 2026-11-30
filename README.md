# Kaizten Analytics GitHub Page

Static website for Kaizten Analytics built with Astro 7 and deployed to GitHub Pages.

## Development

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
```

## Publish to GitHub Pages

With Node.js 24+, npm, Git and an authenticated GitHub CLI (`gh auth login`), run
from `main`:

```sh
./scripts/script-publish-github-page.sh -m "Publish website updates"
```

The script deletes root lock files, `dist/` and `node_modules/`, reinstalls with
npm, regenerates `package-lock.json`, and builds the site. It commits **all local
repository changes**, pushes to `origin/main`, and waits for the existing GitHub
Actions deployment. If there are no commits to push, it triggers the workflow
manually. Integrate any remote changes into `main` before running it.


## Routes and navigation

The shared catalogue in `scripts/site-routes.mjs` discovers Markdown pages and
resource directories. Page URLs use lowercase, hyphenated slugs with trailing
slashes; `index.md` renders at its directory URL. Source filenames stay unchanged.
Astro page components import the catalogue through `src/data/routes.ts`.

The header and homepage share the same visible sections. Navigation readiness is
explicit: update `sectionDefinitions` and `isVisible` when documentation is ready.
The Tools catalogue displays all registered tools, including those whose
documentation is still in progress.
Index titles are independent of document content: `scripts/navigation-titles.mjs`
defines navigation labels and falls back to a formatted route name. Markdown
headings, paragraphs, and code comments never determine these labels.

Hidden pages retain their direct URLs. Brand Identity has no content and remains
hidden; no unrelated destination is substituted.

The build resolves authored links, copies downloadable resources and legacy images,
and emits HTML redirects for known older page URLs. Redirects preserve queries and
fragments in browsers with JavaScript and include a meta refresh and fallback link.
Source `.md` links are rewritten to canonical page URLs, rather than served as HTML
under a Markdown content type. Unknown links and missing assets fail the build.

Run the build and route regression checks before publishing:

```sh
npm run build
npm test
```

The checks cover canonical URLs, legacy mappings, navigation visibility, directory
landings, and internal page/image/download destinations throughout the built site.


## Appearance and themes

Global styles define separate reading and catalogue widths, compact article
headings, and responsive layouts for desktop, tablet and mobile. The header uses
the existing Kaizten logo; inline SVG icons share the current text color.

The color selector supports System, Light and Dark. A saved choice is applied
before content is displayed and synchronized between tabs. Without JavaScript,
the palette follows the system preference and the mobile navigation stays visible.

Breadcrumbs and active section labels use the shared route catalogue, independently
of Markdown content. Standalone Markdown images may include an optional title to
show a caption: `![Alternative text](image.png "Caption")`. Captions and scrollable
table regions are rendered in both development and production. Code highlighting
includes separate palettes for light and dark themes.

`npm test` covers theme selection and storage failures, mobile-menu dismissal,
rendered navigation, documentation formatting, palette contrast, and route checks.
Browser review should additionally cover 360, 768, 1024 and 1440 px, 200% zoom,
keyboard navigation and reduced-motion preferences.
