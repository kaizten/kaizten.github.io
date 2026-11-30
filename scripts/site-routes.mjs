import { readdirSync } from 'node:fs';
import { navigationTitle } from './navigation-titles.mjs';
import path from 'node:path';

export const contentRoot = path.resolve('src/content');
export const normalizeSlug = (value) => value.toLowerCase().replace(/[\s_]+/g, '-');
export const pageUrl = (value) => {
  const slug = normalizeSlug(value).replace(/^\/+|\/+$/g, '').replace(/(^|\/)index$/, '');
  return slug ? `/${slug}/` : '/';
};
export const sectionDefinitions = [
  ['tools', 'Tools', true], ['development', 'Development', true],
  ['products', 'Products', true], ['partners', 'Partners', true],
  ['internship', 'Internship', true], ['teaching', 'Teaching', false],
  ['problems', 'Problems', false], ['brand-identity', 'Brand Identity', false],
].map(([slug, title, visible]) => ({ slug, title, visible, url: pageUrl(slug) }));
export function isVisible(id) {
  const [section, entry] = id.split('/');
  if (['brand-identity', 'teaching', 'problems'].includes(section)) return false;
  if (section === 'products' && entry) return entry === 'kaizten-task';
  return true;
}
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const name = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(name) : [name];
  });
}
export const routes = new Map();
export const sources = new Map();
export const aliases = new Map();
export const assets = [];
export function registerRoute(catalogue, route) {
  if (catalogue.has(route.url)) throw new Error(`Duplicate route: ${route.url}`);
  catalogue.set(route.url, route);
}
function add(route) {
  registerRoute(routes, route);
  if (route.source) sources.set(route.source, route);
}
function alias(from, to) {
  if (from === to || from === `${to}index.html`) return;
  if (routes.has(from) || (aliases.has(from) && aliases.get(from) !== to)) throw new Error(`Conflicting alias: ${from}`);
  aliases.set(from, to);
}
const files = walk(contentRoot);
for (const filename of files.filter(name => name.endsWith('.md'))) {
  const source = path.relative(contentRoot, filename).split(path.sep).join('/');
  const id = source.slice(0, -3);
  const title = navigationTitle(id);
  add({ id, source, url: pageUrl(id), title, visible: isVisible(id), kind: 'page' });
}
for (const filename of files) {
  const source = path.relative(contentRoot, filename).split(path.sep).join('/');
  if (!filename.endsWith('.md')) assets.push({ source, filename, url: `/assets/content/${source}` });
  const parts = source.split('/').slice(0, -1);
  for (let count = 1; count <= parts.length; count++) {
    const id = parts.slice(0, count).join('/');
    const url = pageUrl(id);
    if (!routes.has(url)) add({ id, url, title: sectionDefinitions.find(s => s.slug === id)?.title ?? navigationTitle(id), visible: isVisible(id), kind: 'directory' });
  }
}
// Legacy screenshots live outside Astro's public directory; retain their URLs.
for (const filename of walk(path.resolve('images'))) {
  const source = path.relative(path.resolve('images'), filename).split(path.sep).join('/');
  assets.push({ source: `images/${source}`, filename, url: `/images/${source}` });
}
assets.push({ source: 'partners/la-gaviota/docker-compose.yml', filename: path.resolve('public/partners/la-gaviota/docker-compose.yml'), url: '/partners/la-gaviota/docker-compose.yml' });
for (const route of routes.values()) {
  if (!route.source) continue;
  const old = route.source.slice(0, -3);
  alias(`/${old}/`, route.url);
  alias(`/${old}.html`, route.url);
}
for (const name of ['entity_tests', 'enumerate_tests', 'value-object_tests']) {
  for (const prefix of ['development/java/hexagonal-architecture', 'development/hexagonal-architecture']) {
    alias(`/${prefix}/${name}.html`, pageUrl(`development/hexagonal-architecture/${name}`));
  }
}
export function validateAliases(catalogue, redirects) {
  for (const [from, to] of redirects) {
    if (catalogue.has(from) || !catalogue.has(to) || redirects.has(to)) throw new Error(`Invalid redirect: ${from} -> ${to}`);
  }
}
validateAliases(routes, aliases);
export function children(url) {
  return [...routes.values()].filter(route => route.visible && route.url !== url && route.url.startsWith(url) && !route.url.slice(url.length).replace(/\/$/, '').includes('/'));
}
export function withBase(url, base = '/') {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)) return url;
  const prefix = base.replace(/\/$/, '');
  if (prefix && (url === prefix || url.startsWith(prefix + '/'))) return url;
  return `${prefix}/${url.replace(/^\//, '')}`;
}
export function resolveLink(href, route) {
  if (!href || href.startsWith('#')) return href;
  if (href.startsWith('www.')) return `https://${href}`;
  let parsed;
  try { parsed = new URL(href, `https://kaizten.github.io${route.url}`); } catch { return href; }
  if (parsed.origin !== 'https://kaizten.github.io') return href;
  const suffix = parsed.search + parsed.hash;
  const decoded = decodeURIComponent(parsed.pathname);
  if (routes.has(decoded)) return decoded + suffix;
  if (aliases.has(decoded)) return aliases.get(decoded) + suffix;
  // Markdown links are authored relative to the source file, not its output directory.
  if (route.source && !href.startsWith('/') && !href.startsWith('http')) {
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(route.source), decodeURIComponent(href.split(/[?#]/)[0])));
    const page = sources.get(relative) ?? sources.get(`${relative}.md`) ?? sources.get(`${relative}/index.md`);
    if (page) return page.url + suffix;
    const asset = assets.find(asset => asset.source === relative);
    if (asset) return asset.url + suffix;
  }
  const canonical = pageUrl(decoded.replace(/\.(md|html)$/, ''));
  if (routes.has(canonical)) return canonical + suffix;
  return href;
}
