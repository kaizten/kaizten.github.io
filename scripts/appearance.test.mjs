import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import { themeChoice, resolveTheme } from '../src/scripts/theme-preference.mjs';
import { presentDocument, documentPresentation } from './document-presentation.mjs';

const built = route => readFileSync(`dist/${route ? route + '/' : ''}index.html`, 'utf8');

test('theme choices follow the system by default and respect explicit choices', () => {
  for (const invalid of [null, '', 'invalid']) assert.equal(themeChoice(invalid), 'system');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

test('theme control persists choices, follows system changes and handles denied storage', () => {
  const listeners = new Map();
  const systemListeners = new Map();
  const controlListeners = new Map();
  const control = { value: 'system', addEventListener: (key, fn) => controlListeners.set(key, fn) };
  const system = { matches: true, addEventListener: (key, fn) => systemListeners.set(key, fn) };
  const dataset = {};
  const storage = new Map();
  const context = {
    themeChoice, resolveTheme,
    document: { documentElement: { dataset }, querySelector: () => control },
    window: { matchMedia: () => system, addEventListener: (key, fn) => listeners.set(key, fn) },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  const source = stripTypeScriptTypes(readFileSync('src/scripts/theme.ts', 'utf8').replace(/^import[^\n]*\n/, ''));
  runInNewContext(source, context);
  assert.equal(dataset.theme, 'dark');
  control.value = 'light';
  controlListeners.get('change')();
  assert.equal(storage.get('kaizten-theme'), 'light');
  assert.equal(dataset.theme, 'light');
  systemListeners.get('change')();
  assert.equal(dataset.theme, 'light');
  listeners.get('storage')({ key: 'kaizten-theme', newValue: 'dark' });
  assert.equal(dataset.theme, 'dark');
  control.value = 'system';
  controlListeners.get('change')();
  system.matches = false;
  systemListeners.get('change')();
  assert.equal(dataset.theme, 'light');
  context.localStorage.setItem = () => { throw new Error('Storage disabled'); };
  control.value = 'dark';
  assert.doesNotThrow(() => controlListeners.get('change')());
  assert.equal(dataset.theme, 'dark');
});

test('initial theme is applied before page content, including without storage access', () => {
  const script = built('').match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script?.includes('kaizten-theme'));
  for (const [choice, systemDark, expected] of [['light', true, 'light'], ['dark', false, 'dark'], ['system', true, 'dark']]) {
    const dataset = {};
    runInNewContext(script, { document: { documentElement: { dataset } }, localStorage: { getItem: () => choice }, matchMedia: () => ({ matches: systemDark }) });
    assert.equal(dataset.theme, expected);
    assert.equal(dataset.js, 'true');
  }
  const dataset = {};
  assert.doesNotThrow(() => runInNewContext(script, { document: { documentElement: { dataset } }, localStorage: { getItem: () => { throw new Error('Denied'); } }, matchMedia: () => ({ matches: true }) }));
  assert.equal(dataset.theme, 'dark');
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
  assert.ok(built('development/vuejs/style-guide').includes('--shiki-dark:'));
  for (const route of ['', 'tools', 'internship/ull', 'internship/ull/github-issues']) {
    const html = built(route);
    assert.equal((html.match(/id="main-content"/g) || []).length, 1, route);
    assert.ok(html.includes('class="skip-link"'), route);
    assert.ok(html.includes('id="theme-select"'), route);
    assert.ok(html.includes('rel="icon"'), route);
    assert.ok(html.includes('class="brand-logo"'), route);
  }
  assert.ok(!built('tools').includes('class="info-card-icon" aria-hidden="true">JSON'));
  assert.ok(built('tools').includes('aria-label="GitHub: Json Validator"'));
});

test('both palettes keep body text, secondary text and links readable on their surfaces', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const light = css.match(/:root\s*\{([^}]+)\}/)[1];
  const dark = css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1];
  const luminance = hex => {
    const rgb = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  for (const palette of [light, dark]) {
    const values = new Map([...palette.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(match => [match[1], match[2]]));
    for (const text of ['text', 'muted', 'accent-strong']) for (const surface of ['bg', 'surface', 'surface-muted']) {
      const a = luminance(values.get(text)), b = luminance(values.get(surface));
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, `${text} on ${surface}`);
    }
  }
});
