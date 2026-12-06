import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { maliciousRecord, payloads, recorded, skillRoot } from '../helpers.mjs';

const { embedJson, checkRecord, renderReport } = await import(join(skillRoot, 'scripts', 'report.mjs'));
const { galleryIndex, escapeHtml } = await import(join(skillRoot, 'scripts', 'gallery.mjs'));

const scriptBodies = html => [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(m => ({ attrs: m[1], body: m[2] }));

test('embedded JSON cannot close its script element or break lines', () => {
  const text = embedJson({ a: '</script><script>x()</script>', b: '<!--', c: '\u2028\u2029', d: '&amp;' });
  assert.doesNotMatch(text, /[<>&\u2028\u2029]/);
  assert.deepEqual(JSON.parse(text), { a: '</script><script>x()</script>', b: '<!--', c: '\u2028\u2029', d: '&amp;' });
});

test('a report of hostile evidence contains exactly the scripts the template defines', async () => {
  const html = await renderReport([await maliciousRecord()]);
  const scripts = scriptBodies(html);
  assert.equal(scripts.length, 3);
  assert.deepEqual(scripts.map(s => s.attrs.trim()), ['type="application/json" id="what-if-data"', 'type="importmap"', 'type="module"']);
  for (const payload of payloads()) {
    const visibleMarkup = payload.includes('<') ? payload : null;
    if (visibleMarkup) assert.ok(!html.includes(visibleMarkup), `payload appears unescaped: ${payload.slice(0, 40)}`);
  }
  const data = JSON.parse(scripts[0].body);
  assert.match(data.records[0].experiment.question, /window\.__whatIfPwned/);
  const head = html.slice(0, html.indexOf('<script'));
  assert.doesNotMatch(head, /<(script|img|svg|iframe)\b/i, 'the title and styles inject no markup');
  assert.match(head, /<title>[^<]*&lt;script&gt;[^<]*<\/title>/, 'the title payload is escaped text');
});

test('the report ships a restrictive content security policy', async () => {
  const html = await renderReport([recorded('keys-identity')]);
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const directive of ["default-src 'none'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'", 'img-src data:']) {
    assert.ok(csp.includes(directive), directive);
  }
  assert.doesNotMatch(html, /https?:\/\/[^"'\s)]*\.(js|css|woff2?)\b/, 'no remote assets');
});

test('records are validated before they are embedded', async () => {
  const good = recorded('async-race');
  await checkRecord(good);
  await assert.rejects(checkRecord({ ...good, schema: 'what-if/evidence@9' }), /unsupported evidence schema/);
  await assert.rejects(checkRecord({ ...good, id: '<script>' }), /id is missing or malformed/);
  await assert.rejects(checkRecord([]), /JSON object/);
  const badUrl = structuredClone(good);
  badUrl.experiment.references = [{ title: 'x', url: 'javascript:alert(1)' }];
  await assert.rejects(checkRecord(badUrl), /references\[0\]\.url/);
  const badSource = structuredClone(good);
  badSource.sources = [{ path: 'a.dart', content: 1 }];
  await assert.rejects(checkRecord(badSource), /sources must be/);
  const badTrace = structuredClone(good);
  badTrace.traces.standard.unprotected.steps[0].events[0].type = 'script';
  await assert.rejects(checkRecord(badTrace), /traces\.standard\.unprotected/);
  await assert.rejects(renderReport([good], { depth: '<b>' }), /Unknown depth/);
});

test('the gallery escapes every recorded string and only links to https', async () => {
  const record = await maliciousRecord('provider-subscription');
  const html = galleryIndex([record]);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<(img|svg|iframe)\b/i);
  assert.doesNotMatch(html, /<[a-z][^>]*\son\w+\s*=/i, 'no event-handler attributes');
  assert.match(html, /&lt;img src=x onerror=/);
  assert.throws(() => galleryIndex([record], { repository: 'javascript:alert(1)' }), /https URL/);
  assert.throws(() => galleryIndex([record], { repository: 'https://x" onmouseover="a' }), /https URL/);
  assert.equal(escapeHtml(`<a href='x'>&</a>`), '&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;');
});
