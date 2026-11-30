import { defineConfig } from "astro/config";

import { routeOutput } from "./scripts/route-output.mjs";

import { documentPresentation } from "./scripts/document-presentation.mjs";

export default defineConfig({
  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
    },
  },
  integrations: [documentPresentation(), routeOutput()],
  site: "https://kaizten.github.io",
  base: "/",
});
