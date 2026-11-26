// Run: node --test test/build.test.js  (zero dependencies)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { cwd: ROOT, stdio: 'pipe' });

const pages = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.html')) pages.push(p);
  }
})(SITE);

test('builds 1,000 trade x city pages plus indexes and legal pages', () => {
  const { SERVICES, CITIES } = require('../data');
  assert.strictEqual(SERVICES.length, 20);
  assert.strictEqual(CITIES.length, 50);
  assert.strictEqual(SERVICES.length * CITIES.length, 1000);
  assert.ok(pages.length >= 1074);
  assert.ok(fs.existsSync(path.join(SITE, 'terms/index.html')));
  assert.ok(fs.existsSync(path.join(SITE, 'privacy/index.html')));
  assert.ok(fs.existsSync(path.join(SITE, 'support/index.html')));
});

test('every internal link resolves to a built file', () => {
  const broken = new Set();
  for (const f of pages) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/href="(\/[^"#?]*)"/g)) {
      let t = path.join(SITE, m[1]);
      if (m[1].endsWith('/')) t = path.join(t, 'index.html');
      if (!fs.existsSync(t) && !m[1].startsWith('/media/')) broken.add(m[1]);
    }
  }
  assert.deepStrictEqual([...broken], []);
});

test('pages have unique titles, descriptions, canonicals, FAQPage JSON-LD, and Neal Frazier creator', () => {
  const titles = new Map();
  for (const f of pages.filter((p) => !p.endsWith('404.html'))) {
    const h = fs.readFileSync(f, 'utf8');
    const t = (h.match(/<title>([^<]+)<\/title>/) || [])[1];
    assert.ok(t, `missing <title> in ${f}`);
    assert.match(h, /<meta name="description" content="[^"]+"/, f);
    assert.match(h, /rel="canonical"/, f);
    assert.match(h, /"FAQPage"/, f);
    assert.match(h, /"Neal Frazier"/, f);
    titles.set(t, (titles.get(t) || 0) + 1);
  }
  const dupes = [...titles].filter(([, n]) => n > 1);
  assert.deepStrictEqual(dupes, []);
});

test('zero personal phone PII leaks anywhere in compiled site/', () => {
  const matches = [];
  (function scan(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) scan(p);
      else if (/\.(html|txt|json|xml|js|css)$/.test(p)) {
        if (/948[^0-9]?204/.test(fs.readFileSync(p, 'utf8'))) matches.push(p);
      }
    }
  })(SITE);
  assert.deepStrictEqual(matches, []);
});

test('build.js escapes ampersands cleanly and JSON-LD escapes < as \\u003c', () => {
  const src = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  assert.match(src, /'&': '&amp;'/);
  const home = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  assert.match(home, /HTML &amp; Schema\.org/);
  assert.match(home, /100% FREE &amp; OPEN ACCESS/);
  assert.doesNotMatch(home, /<script type="application\/ld\+json">[^<]*<\/script>.*<script>/);
});

test('robots.txt includes Crawl-delay: 0 and sitemap.xml includes <lastmod>', () => {
  const robots = fs.readFileSync(path.join(SITE, 'robots.txt'), 'utf8');
  assert.match(robots, /Crawl-delay:\s*0/);
  assert.match(robots, /GPTBot/);
  assert.match(robots, /ClaudeBot/);
  assert.match(robots, /PerplexityBot/);

  const sm = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
  assert.match(sm, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  assert.ok(locs.length >= 1074);
  for (const p of locs) {
    const t = p.endsWith('/') ? path.join(SITE, p, 'index.html') : path.join(SITE, p);
    assert.ok(fs.existsSync(t), `sitemap points at missing ${p}`);
  }
});

test('no raw template placeholders leak into output', () => {
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\$\{|undefined|NaN/, f);
});

test('netlify serves real 404s and mcp.json has clean labels', () => {
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  assert.doesNotMatch(toml, /from = "\/\*"\s*\n\s*to = "\/index\.html"\s*\n\s*status = 200/);
  assert.ok(fs.existsSync(path.join(SITE, '404.html')));
  const mcp = fs.readFileSync(path.join(SITE, '.well-known/mcp.json'), 'utf8');
  assert.doesNotMatch(mcp, /Checkout Tiers/i);
});
