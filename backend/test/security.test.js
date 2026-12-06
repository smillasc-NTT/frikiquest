// #14: CORS y CSP. Sin CORS_ORIGIN en producción no se permite ningún origen externo,
// y las respuestas llevan una Content-Security-Policy.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { startServer } = require('./helpers');

const configPath = path.resolve(__dirname, '../src/config.js');

test('en producción, sin CORS_ORIGIN, no se permiten orígenes externos', () => {
  const env = { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) };
  delete env.CORS_ORIGIN;
  const result = spawnSync(process.execPath, ['-e', `console.log(JSON.stringify(require(${JSON.stringify(configPath)}).corsOrigin))`], {
    cwd: os.tmpdir(),
    env,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'false');
});

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

test('las respuestas incluyen una Content-Security-Policy restrictiva', async () => {
  const res = await fetch(server.base + '/health');
  const csp = res.headers.get('content-security-policy');
  assert.ok(csp, 'falta la cabecera Content-Security-Policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
});

test('la CSP permite los avatares de api.dicebear.com que usa el frontend', async () => {
  const res = await fetch(server.base + '/health');
  const csp = res.headers.get('content-security-policy');
  const imgSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('img-src')) || '';
  assert.match(imgSrc, /https:\/\/api\.dicebear\.com/);
});
