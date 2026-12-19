import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSource = fs.readFileSync(path.join(root, 'frontend/src/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'frontend/styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');

 test('the root route renders the public homepage before checking saved projects', () => {
  assert.match(appSource, /function render\(\)\s*\{\s*if \(page === 'home'\) \{ app\.innerHTML = landingPage\(\); return; \}/);
  assert.match(appSource, /let page = 'home';/);
});

test('homepage is implemented as semantic editable HTML, not a flattened PNG', () => {
  assert.match(appSource, /<main class="home-page"/);
  assert.match(appSource, /<header class="home-header">/);
  assert.match(appSource, /<section class="home-hero">/);
  assert.match(appSource, /<h1>The client asked for<br>a website\. <span>Half of it<br>is still undecided\.<\/span><\/h1>/);
  assert.match(appSource, /home-desktop-break/);
  assert.match(appSource, /class="home-preview-grid"/);
  assert.match(appSource, /class="home-preview-panel"/);
  assert.doesNotMatch(appSource, /landing-reference-image|src="\/assets\/homepage-reference\.png"/);
  assert.match(css, /\.home-preview-grid\s*\{[^}]*display:grid/s);
  assert.match(html, /<div id="app"/);
});

test('the two booking previews remain side by side at desktop sizes', () => {
  assert.match(appSource, /A\. Enquiry first/);
  assert.match(appSource, /B\. Live slots/);
  assert.match(css, /\.home-preview-grid\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/s);
});

test('all homepage navigation and CTA actions are wired to real app actions', () => {
  for (const action of ['open-workspace', 'projects', 'begin', 'try-sample']) {
    assert.ok(appSource.includes(`data-action="${action}"`), `missing ${action} control`);
  }
  assert.match(appSource, /if \(action === 'open-workspace'\)/);
  assert.match(appSource, /if \(action === 'begin' \|\| action === 'new-project'\)/);
});

test('the original PNG remains bundled as a visual reference but is not rendered as the homepage', () => {
  const png = fs.readFileSync(path.join(root, 'frontend/assets/homepage-reference.png'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1600);
  assert.equal(png.readUInt32BE(20), 788);
  assert.doesNotMatch(appSource, /homepage-reference\.png/);
});
