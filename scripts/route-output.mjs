import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { routes, aliases, assets, resolveLink, withBase } from './site-routes.mjs';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
export function routeOutput() {
  let base = '/';
  return {
    name: 'site-route-output',
    hooks: {
      'astro:config:done': ({ config }) => { base = config.base; },
      'astro:build:done': ({ dir }) => finalizeOutput(fileURLToPath(dir), base),
    },
  };
}
export function finalizeOutput(output, base = '/') {
  const prefix = base.replace(/\/$/, '');
  const unbase = url => prefix && url.startsWith(prefix + '/') ? url.slice(prefix.length) : url;
  for (const asset of assets) {
    const destination = path.join(output, asset.url);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(asset.filename, destination);
  }
  const fileFor = url => path.join(output, decodeURIComponent(url).replace(/^\//, ''), url.endsWith('/') ? 'index.html' : '');
  const exists = url => existsSync(fileFor(url));
  const missing = [];
  const visit = folder => readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? visit(path.join(folder, entry.name)) : [path.join(folder, entry.name)]);
  for (const filename of visit(output).filter(file => file.endsWith('.html'))) {
    const url = '/' + path.relative(output, filename).split(path.sep).join('/').replace(/index\.html$/, '');
    const route = routes.get(url) ?? { url };
    let html = readFileSync(filename, 'utf8');
    html = html.replace(/<a\b([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, (original, before, href, after, label) => {
      const decoded = href.replaceAll('&amp;', '&');
      const resolved = resolveLink(unbase(decoded), route);
      let target;
      try { target = new URL(resolved, `https://kaizten.github.io${url}`); } catch { return original; }
      if (target.origin === 'https://kaizten.github.io' && !decoded.startsWith('#') && decoded !== '') {
        if (!exists(unbase(target.pathname)) && !aliases.has(decodeURIComponent(unbase(target.pathname)))) {
          missing.push(`${url}: ${decoded}`);
          return original;
        }
      }
      return `<a${before}href="${escape(target.origin === 'https://kaizten.github.io' ? withBase(resolved, base) : resolved)}"${after}>${label}</a>`;
    });
    // Resource URLs use the same deployment base as page links.
    html = html.replace(/<(?:a|img|script|link)\b[^>]*>/g, tag => tag.replace(/\b(href|src)="([^"]*)"/g, (original, attribute, href) => {
      if (!href || href.startsWith('#')) return original;
      const target = new URL(href.replaceAll('&amp;', '&'), `https://kaizten.github.io${url}`);
      if (target.origin !== 'https://kaizten.github.io') return original;
      const destination = withBase(unbase(target.pathname) + target.search + target.hash, base);
      return `${attribute}="${escape(destination)}"`;
    }));
    writeFileSync(filename, html);
  }
  if (missing.length) throw new Error(`Unresolved internal links:\n${missing.join('\n')}`);
  for (const [from, to] of aliases) {
    const filename = fileFor(from);
    if (existsSync(filename)) throw new Error(`Redirect output collision: ${from}`);
    mkdirSync(path.dirname(filename), { recursive: true });
    const destination = withBase(to, base);
    writeFileSync(filename, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page moved</title><link rel="canonical" href="https://kaizten.github.io${escape(destination)}"><meta http-equiv="refresh" content="0;url=${escape(destination)}"><meta name="robots" content="noindex"></head><body><p>This page has moved. <a href="${escape(destination)}">Continue to the current page</a>.</p><script>location.replace(${JSON.stringify(destination)} + location.search + location.hash);</script></body></html>`);
  }
  const failures = validateOutput(output, base);
  if (failures.length) throw new Error(`Broken generated resources:\n${failures.join('\n')}`);
  console.log(`[routes] Generated ${aliases.size} legacy redirects; all internal page links resolved.`);
}

// Validate the built artifact, including redirect files, CSS, scripts and images.
export function validateOutput(output, base = '/') {
  const failures = [];
  const prefix = base.replace(/\/$/, '');
  const visit = folder => readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? visit(path.join(folder, entry.name)) : [path.join(folder, entry.name)]);
  for (const filename of visit(output).filter(file => file.endsWith('.html'))) {
    const relative = path.relative(output, filename).split(path.sep).join('/');
    const page = withBase('/' + relative.replace(/index\.html$/, ''), base);
    const html = readFileSync(filename, 'utf8');
    for (const tag of html.matchAll(/<(?:a|img|script|link)\b[^>]*>/g)) {
      const attribute = tag[0].match(/\b(?:href|src)="([^"]*)"/);
      if (!attribute) continue;
      const href = attribute[1].replaceAll('&amp;', '&');
      const url = new URL(href, `https://kaizten.github.io${page}`);
      if (url.origin !== 'https://kaizten.github.io') continue;
      let local = decodeURIComponent(url.pathname);
      if (prefix && local.startsWith(prefix + '/')) local = local.slice(prefix.length);
      const target = path.join(output, local.replace(/^\//, ''));
      if (!existsSync(target) || (local.endsWith('/') && !existsSync(path.join(target, 'index.html')))) failures.push(`${page}: ${href}`);
    }
  }
  return failures;
}
