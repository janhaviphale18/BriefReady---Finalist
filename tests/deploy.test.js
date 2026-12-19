import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { healthPayload } from '../backend/health.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('deployment adapters report local-first storage without claiming a cloud database', () => {
  const health = healthPayload();
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'local-first');
  assert.equal(health.projectStorage, 'browser-localStorage');
  assert.equal(health.serverStoresProjectData, false);
});

test('Netlify and Vercel deployment configuration use the generated static frontend', () => {
  const netlify = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.match(netlify, /publish\s*=\s*"dist"/);
  assert.match(netlify, /\[functions\][\s\S]*directory\s*=\s*"netlify\/functions"/);
  assert.equal(vercel.outputDirectory, 'dist');
  assert.equal(vercel.buildCommand, 'npm run build');
});

import { spawn } from 'node:child_process';
import net from 'node:net';

test('local backend serves the homepage, application bundle and health endpoint', { timeout: 12000 }, async (context) => {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  const child = spawn(process.execPath, ['backend/server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  context.after(() => child.kill());
  let home;
  let health;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      home = await fetch(`http://127.0.0.1:${port}/`);
      health = await fetch(`http://127.0.0.1:${port}/api/health`);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.equal(home?.status, 200);
  assert.match(home.headers.get('content-type') || '', /text\/html/);
  const app = await fetch(`http://127.0.0.1:${port}/src/app.js`);
  assert.equal(app.status, 200);
  assert.match(app.headers.get('content-type') || '', /javascript/);
  assert.equal(health?.status, 200);
  const payload = await health.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.serverStoresProjectData, false);
});
