// SEO completeness audit for every generated trade page (zero dependencies).
// Run: node --test test/test_seo_health.js
// Fails on the first defect class with file paths so the generator can be fixed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');

function walkHtml(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walkHtml(p, out);
    else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

function tag(html, name) {
  const m = html.match(new RegExp(`<${name}(\\s[^>]*)?>`, 'i'));
  return m ? m[0] : null;
}

function metaContent(html, attr, value) {
  const re = new RegExp(`<meta[^>]*${attr}=["']${value}["'][^>]*>`, 'i');
  const m = html.match(re);
  if (!m) return null;
  const c = m[0].match(/content=["']([^"']*)["']/i);
  return c ? c[1] : '';
}

const pages = walkHtml(SITE);

test('site builds to at least 1000 HTML pages', () => {
  assert.ok(pages.length >= 1000, `expected >= 1000 pages, found ${pages.length}`);
});

test('every page has a non-empty <title>', () => {
  const bad = [];
  for (const p of pages) {
    const html = fs.readFileSync(p, 'utf8');
    const m = html.match(/<title>([^<]*)<\/title>/i);
    if (!m || !m[1].trim() || m[1].length > 120) bad.push(path.relative(SITE, p));
    if (bad.length >= 5) break;
  }
  assert.deepStrictEqual(bad, [], `pages with missing/empty/oversize <title>: ${bad.join(', ')}`);
});

test('every page has meta description + canonical + og:title', () => {
  const bad = { desc: [], canon: [], og: [] };
  for (const p of pages) {
    const html = fs.readFileSync(p, 'utf8');
    const rel = path.relative(SITE, p);
    if (!metaContent(html, 'name', 'description')) bad.desc.push(rel);
    if (!/<link[^>]*rel=["']canonical["'][^>]*>/i.test(html)) bad.canon.push(rel);
    if (metaContent(html, 'property', 'og:title') === null) bad.og.push(rel);
    if (bad.desc.length + bad.canon.length + bad.og.length >= 9) break;
  }
  assert.deepStrictEqual(bad, { desc: [], canon: [], og: [] }, `SEO tag gaps: ${JSON.stringify(bad).slice(0, 400)}`);
});

test('exactly one h1 per page and no lorem/placeholder copy', () => {
  const badH1 = [];
  const badCopy = [];
  for (const p of pages) {
    const html = fs.readFileSync(p, 'utf8');
    const rel = path.relative(SITE, p);
    const h1s = html.match(/<h1(\s[^>]*)?>/gi) || [];
    if (h1s.length !== 1) badH1.push(`${rel} (${h1s.length})`);
    const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    if (/lorem ipsum|TODO|FIXME|XXX|placeholder text/i.test(body)) badCopy.push(rel);
    if (badH1.length + badCopy.length >= 9) break;
  }
  assert.deepStrictEqual({ badH1, badCopy }, { badH1: [], badCopy: [] },
    `h1/copy defects: ${JSON.stringify({ badH1, badCopy }).slice(0, 400)}`);
});
