import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import { presentDocument, documentPresentation } from './document-presentation.mjs';

const built = route => readFileSync(`dist/${route ? route + '/' : ''}index.html`, 'utf8');

test('the site always uses light styling without reading saved or system theme preferences', () => {
  const html = built('');
  assert.ok(html.includes('<html lang="en" data-theme="light">'));
  assert.ok(html.includes('name="color-scheme" content="light"'));
  assert.ok(!html.includes('theme-select'));
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const dataset = { theme: 'light' };
  assert.doesNotThrow(() => runInNewContext(script, {
    document: { documentElement: { dataset } },
    localStorage: { getItem: () => { throw new Error('Stored dark preference must not be read'); } },
    matchMedia: () => { throw new Error('Dark system preference must not be read'); },
  }));
  assert.equal(dataset.theme, 'light');
  assert.equal(dataset.js, 'true');
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.ok(!css.includes('prefers-color-scheme'));
  assert.ok(!css.includes('--shiki-dark'));
});

test('mobile navigation opens, dismisses with Escape and returns keyboard focus', () => {
  const handlers = new Map();
  const toggleHandlers = new Map();
  const navHandlers = new Map();
  let resize;
  let focused = false;
  const classes = new Set();
  const attrs = new Map();
  class Node {}
  class Element extends Node { closest() { return true; } }
  const toggle = { addEventListener: (key, fn) => toggleHandlers.set(key, fn), contains: node => node === toggle, setAttribute: (key, value) => attrs.set(key, value), focus: () => { focused = true; } };
  const navigation = { addEventListener: (key, fn) => navHandlers.set(key, fn), contains: node => node === navigation, classList: {
    toggle: name => { if (classes.has(name)) { classes.delete(name); return false; } classes.add(name); return true; },
    remove: name => classes.delete(name), contains: name => classes.has(name),
  } };
  const source = stripTypeScriptTypes(readFileSync('src/scripts/navigation.ts', 'utf8'));
  runInNewContext(source, { Node, Element, document: { querySelector: selector => selector === '.nav-toggle' ? toggle : navigation, addEventListener: (key, fn) => handlers.set(key, fn) }, window: { matchMedia: () => ({ addEventListener: (_, fn) => { resize = fn; } }) } });
  toggleHandlers.get('click')();
  assert.equal(attrs.get('aria-expanded'), 'true');
  handlers.get('keydown')({ key: 'Escape' });
  assert.equal(attrs.get('aria-expanded'), 'false');
  assert.equal(focused, true);
  toggleHandlers.get('click')();
  handlers.get('click')({ target: new Node() });
  assert.equal(attrs.get('aria-expanded'), 'false');
  toggleHandlers.get('click')();
  navHandlers.get('click')({ target: new Element() });
  assert.equal(attrs.get('aria-expanded'), 'false');
  toggleHandlers.get('click')();
  resize();
  assert.equal(attrs.get('aria-expanded'), 'false');
});

test('captions and tables are semantic and preserve content and image metadata', async () => {
  const marker = JSON.stringify({ src: './image.png', alt: 'Screenshot', title: '<script>unsafe</script> & details', index: 0 }).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const html = presentDocument(`<p><img __ASTRO_IMAGE_="${marker}"></p><table><thead><tr><th>Title</th></tr></thead><tbody><tr><td>Value</td></tr></tbody></table>`);
  assert.ok(html.includes('<figure class="doc-figure">'));
  assert.ok(html.includes('<figcaption>&lt;script&gt;unsafe&lt;/script&gt; &amp; details</figcaption>'));
  assert.ok(html.includes('__ASTRO_IMAGE_='));
  assert.ok(html.includes('tabindex="0" role="region"'));
  assert.ok(html.includes('<td>Value</td>'));
  assert.equal(presentDocument('<p>Before <img src="icon.svg" alt="Icon"> after</p>'), '<p>Before <img src="icon.svg" alt="Icon"> after</p>');
  let processor;
  const metadata = { headings: [], localImagePaths: ['./image.png'] };
  documentPresentation().hooks['astro:config:setup']({ config: { markdown: { processor: { createRenderer: async () => ({ render: async () => ({ code: '<table></table>', metadata }) }) } } }, updateConfig: config => { processor = config.markdown.processor; } });
  const renderer = await processor.createRenderer({});
  const result = await renderer.render('content');
  assert.equal(result.metadata, metadata);
  assert.ok(result.code.includes('class="table-scroll"'));
});

test('rendered pages include breadcrumbs, active navigation, captions and distinct index layouts', () => {
  const article = built('internship/ull/github-issues');
  assert.ok(article.includes('href="/internship/" aria-current="location"'));
  assert.ok(article.includes('aria-label="Breadcrumb"'));
  assert.ok(article.includes('Universidad de La Laguna'));
  assert.ok(article.includes('<span aria-current="page">GitHub Issues</span>'));
  assert.ok(article.includes('<figcaption>GitHub issue</figcaption>'));
  assert.ok(built('internship/ull').includes('markdown-page directory-page'));
  assert.ok(!article.includes('directory-page'));
  assert.ok(built('development/vuejs/style-guide').includes('class="table-scroll"'));
  assert.ok(built('development/vuejs/style-guide').includes('github-light'));
  assert.ok(!built('development/vuejs/style-guide').includes('github-dark'));
  for (const route of ['', 'tools', 'internship/ull', 'internship/ull/github-issues']) {
    const html = built(route);
    assert.equal((html.match(/id="main-content"/g) || []).length, 1, route);
    assert.ok(html.includes('class="skip-link"'), route);
    assert.ok(!html.includes('id="theme-select"'), route);
    assert.ok(html.includes('rel="icon"'), route);
    assert.ok(html.includes('class="brand-logo"'), route);
  }
  assert.ok(!built('tools').includes('class="info-card-icon" aria-hidden="true">JSON'));
  assert.ok(built('tools').includes('aria-label="GitHub: Json Validator"'));
});

test('the light palette keeps body text, secondary text and links readable on their surfaces', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const light = css.match(/:root\s*\{([^}]+)\}/)[1];
  const luminance = hex => {
    const rgb = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  for (const palette of [light]) {
    const values = new Map([...palette.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(match => [match[1], match[2]]));
    for (const text of ['text', 'muted', 'accent-strong']) for (const surface of ['bg', 'surface', 'surface-muted']) {
      const a = luminance(values.get(text)), b = luminance(values.get(surface));
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, `${text} on ${surface}`);
    }
  }
});
