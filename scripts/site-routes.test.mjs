import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { routes, sources, aliases, children, normalizeSlug, pageUrl, withBase, resolveLink, sectionDefinitions, registerRoute, validateAliases } from './site-routes.mjs';
import { validateOutput } from './route-output.mjs';

test('canonical routes normalize case, spaces and underscores, retaining directory indexes', () => {
  assert.equal(normalizeSlug('Brand Identity'), 'brand-identity');
  assert.equal(pageUrl('development/Tests_REST API'), '/development/tests-rest-api/');
  assert.equal(pageUrl('development/grafana/index'), '/development/grafana/');
  for (const url of routes.keys()) assert.match(url, /^\/[a-z0-9/-]+\/$/);
});
test('source-relative links resolve from the Markdown directory and retain suffixes', () => {
  const route = sources.get('development/hexagonal-architecture/index.md');
  assert.equal(resolveLink('./domain/entities.md?view=full#example', route), '/development/hexagonal-architecture/domain/entities/?view=full#example');
  assert.equal(resolveLink('./particion-ubuntu.md', sources.get('internship/ull/infrastructure.md')), '/internship/ull/particion-ubuntu/');
});
test('existing source indexes resolve to their directory landing pages', () => {
  assert.equal(sources.get('development/grafana/index.md').url, '/development/grafana/');
  assert.equal(aliases.get('/development/grafana/index/'), '/development/grafana/');
  assert.equal(aliases.has('/development/grafana/index.html'), false);
});
test('known historical locations redirect directly to real canonical routes', () => {
  assert.equal(aliases.get('/development/java/hexagonal-architecture/entity_tests.html'), '/development/hexagonal-architecture/entity-tests/');
  assert.equal(aliases.get('/internship/ull/issues_app/'), '/internship/ull/issues-app/');
  assert.equal(aliases.get('/development/ddd/entities.html'), '/development/ddd/entities/');
  for (const [from,to] of aliases) {
    assert.ok(routes.has(to), from);
    assert.ok(!routes.has(from), from);
    assert.ok(!aliases.has(to), from);
  }
});
test('assets and external URLs are preserved and the base is applied once', () => {
  const data = 'data:text/plain;base64,SGVsbG8=';
  assert.equal(withBase(data, '/docs/'), data);
  assert.equal(withBase('/tools/', '/docs/'), '/docs/tools/');
  assert.equal(withBase('/docs/tools/', '/docs/'), '/docs/tools/');
  const route = sources.get('development/java/index.md');
  assert.equal(resolveLink('https://example.com/guide.html', route), 'https://example.com/guide.html');
  assert.equal(resolveLink('Dockerfile', route), '/assets/content/development/java/Dockerfile');
});
test('unfinished entries are hidden without removing direct routes', () => {
  assert.deepEqual(sectionDefinitions.filter(section => section.visible).map(section => section.slug), ['tools','development','products','partners','internship']);
  assert.deepEqual(children('/products/').map(route => route.url), ['/products/kaizten-task/']);
  assert.ok(routes.has('/tools/json-validator/'));
  assert.ok(routes.has('/teaching/courses/'));
  assert.ok(!routes.has('/brand-identity/'));
});
test('download-only and nested directories have landing pages', () => {
  for (const url of ['/development/bash/','/development/cplex/','/development/simpy/','/development/hexagonal-architecture/application/']) assert.ok(routes.has(url), url);
});
test('built output has no broken internal links, images, styles or scripts', () => {
  assert.ok(existsSync('dist/index.html'), 'Run npm run build before npm test');
  assert.deepEqual(validateOutput('dist'), []);
  const redirect = readFileSync('dist/development/ddd/entities.html', 'utf8');
  assert.ok(redirect.includes('http-equiv="refresh"'));
  assert.ok(redirect.includes('location.search + location.hash'));
  for (const url of routes.keys()) {
    const actual = 'dist' + url + 'index.html';
    assert.ok(existsSync(actual), url);
  }
  const homepage = readFileSync('dist/index.html', 'utf8');
  for (const slug of ['teaching','problems','brand-identity']) assert.ok(!homepage.includes(`href="/${slug}/"`));
});

test('route collisions and invalid redirect chains fail validation', () => {
  const catalogue = new Map();
  registerRoute(catalogue, { url: '/example/' });
  assert.throws(() => registerRoute(catalogue, { url: '/example/' }), /Duplicate route/);
  assert.throws(() => validateAliases(catalogue, new Map([['/old/', '/missing/']])), /Invalid redirect/);
  assert.throws(() => validateAliases(catalogue, new Map([['/example/', '/example/']])), /Invalid redirect/);
  assert.throws(() => validateAliases(catalogue, new Map([['/old/', '/middle/'], ['/middle/', '/example/']])), /Invalid redirect/);
});


test('index labels use independent navigation metadata rather than Markdown content', () => {
  const ull = children('/internship/ull/');
  assert.equal(ull.find(route => route.url === '/internship/ull/issues-app/').title, 'Issues App');
  assert.ok(!ull.some(route => route.title === 'Borramos archivos lock'));
  assert.equal(routes.get('/tools/github-issue-manager/issues-app/').title, 'Issues App');
  // These documents have unrelated headings, or no heading at all.
  assert.equal(routes.get('/tools/file-server/').title, 'File Server');
  assert.equal(routes.get('/products/kentaro/').title, 'Kentaro');
  assert.equal(routes.get('/tools/json-validator/').title, 'Json Validator');
  assert.equal(routes.get('/development/grafana/').title, 'Grafana');
  assert.equal(routes.get('/internship/ull/').title, 'Universidad de La Laguna');
});


test('all 23 tools remain available in the catalogue and its generated index', () => {
  const expected = [
    'dataset-diff', 'dockerfile-with-entrypoint', 'file-server',
    'github-issue-manager', 'grafana-json-rest-plugin', 'json-validator',
    'kaizten-control-center', 'kaizten-copilot-extension', 'kaizten-request-tool',
    'kaizten-task-lite', 'kaizten-signature-sheets-generator', 'openapi-code-generator',
    'openapi-viewer', 'sheriff', 'tabular-analyzer', 'tabular-merge',
    'tabular-sampler', 'tabular-splitter', 'tabular-to-json', 'test-simulation',
    'uri-content-to-output', 'websocket-client', 'yaml-validator',
  ];
  assert.deepEqual(children('/tools/').map(route => route.url).sort(), expected.map(slug => `/tools/${slug}/`).sort());
  const index = readFileSync('dist/tools/index.html', 'utf8');
  for (const slug of expected) {
    assert.ok(index.includes(`href="/tools/${slug}/"`), slug);
    assert.ok(index.includes(`href="https://github.com/kaizten/${slug}"`), slug);
  }
});
