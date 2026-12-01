// Run: node --test test/spec_links.test.js  (zero dependencies)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'site', 'index.html'), 'utf8');
const JS = fs.readFileSync(path.join(ROOT, 'city_engine.js'), 'utf8');

test('share button present with delegated wiring (no new inline onclick)', () => {
  assert.ok(HTML.includes('id="btnCopySpecLink"'));
  assert.ok(HTML.includes('aria-label="Copy shareable spec link"'));
  assert.ok(JS.includes("getElementById('btnCopySpecLink')"));
  assert.ok(JS.includes("copySpecLink(btnCopySpec)"));
});

test('one-shot spec applier runs before boot preview', () => {
  assert.ok(JS.includes('function applySpecFromURL()'));
  assert.ok(JS.includes('function copySpecLink('));
  assert.ok(JS.includes('__specLinkConsumed'));
  const applyIdx = JS.indexOf('applySpecFromURL();');
  const previewIdx = JS.indexOf('window.generateLivePreview(true);');
  assert.ok(applyIdx > 0 && previewIdx > applyIdx, 'prefill must precede boot preview');
});

test('trade and city validated against live select options', () => {
  assert.ok(JS.includes("selectOptionIfAllowed('synthTradeSelect'"));
  assert.ok(JS.includes("selectOptionIfAllowed('synthCitySelect'"));
  assert.ok(JS.includes('o.value === raw'));
});

test('inputs capped before serializing', () => {
  assert.ok(JS.includes('.slice(0, 120)'));
  assert.ok(JS.includes('.slice(0, 32)'));
});

test('serializes live control IDs that exist in the page', () => {
  for (const id of ['synthTradeSelect', 'synthCitySelect', 'synthBizInput', 'synthPhoneInput']) {
    assert.ok(HTML.includes(`id="${id}"`), `missing control ${id}`);
  }
});

test('zero innerHTML sinks', () => {
  assert.strictEqual((JS.match(/innerHTML/g) || []).length, 0);
  assert.strictEqual((HTML.match(/innerHTML/g) || []).length, 0);
});

test('version pinned to 2.8.0', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, '2.8.0');
  assert.ok(HTML.includes('2.8.0'));
  assert.ok(!HTML.includes('v2.7.0'));
  assert.ok(!HTML.includes('"softwareVersion":"2.7.0"'));
});
