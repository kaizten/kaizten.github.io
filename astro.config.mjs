import { defineConfig } from "astro/config";

import { routeOutput } from "./scripts/route-output.mjs";

import { documentPresentation } from "./scripts/document-presentation.mjs";

export default defineConfig({
  markdown: {
    shikiConfig: {
      theme: "github-light",
    },
  },
  integrations: [documentPresentation(), routeOutput()],
  site: "https://kaizten.github.io",
  base: "/",
});
