// Wrap the configured Markdown renderer so dev and production share presentation.
// This keeps Astro's default processor, image handling and metadata intact.
const decode = value => value.replace(/&(?:quot|amp|lt|gt|apos|#39);/g, entity => ({ '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&apos;': "'", '&#39;': "'" })[entity]);
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export function presentDocument(html) {
  return html
    .replace(/<p>\s*(<img\b(?:[^>"']|"[^"]*"|'[^']*')*>)\s*<\/p>/g, (original, image) => {
      let caption = image.match(/\btitle="([^"]+)"/)?.[1];
      const marker = image.match(/__ASTRO_IMAGE_="([^"]+)"/);
      if (!caption && marker) {
        // Astro stores local-image attributes in a marker until compilation.
        caption = JSON.parse(decode(marker[1])).title;
        if (caption) caption = escape(String(caption));
      }
      if (!caption) return original;
      return `<figure class="doc-figure">${image.replace(/\s+title="[^"]*"/, '')}<figcaption>${caption}</figcaption></figure>`;
    })
    .replace(/<table\b[^>]*>[\s\S]*?<\/table>/g, table => `<div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable data table">${table}</div>`);
}
export function documentPresentation() {
  return {
    name: 'document-presentation',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        const processor = config.markdown.processor;
        updateConfig({ markdown: { processor: {
          name: 'document-presentation',
          async createRenderer(shared) {
            const renderer = await processor.createRenderer(shared);
            return {
              ...renderer,
              async render(...args) {
                const result = await renderer.render(...args);
                return { ...result, code: presentDocument(result.code) };
              },
            };
          },
        } } });
      },
    },
  };
}
