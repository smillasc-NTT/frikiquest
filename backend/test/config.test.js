// #20: la app no debe arrancar sin un JWT_SECRET válido.
// Se ejecuta config.js en un proceso hijo desde un directorio sin .env,
// para que dotenv no aporte un secreto por su cuenta.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const configPath = path.resolve(__dirname, '../src/config.js');

function loadConfig(secret) {
  const env = { ...process.env };
  delete env.JWT_SECRET;
  if (secret !== undefined) env.JWT_SECRET = secret;
  return spawnSync(process.execPath, ['-e', `require(${JSON.stringify(configPath)})`], {
    cwd: os.tmpdir(),
    env,
    encoding: 'utf8',
  });
}

test('config falla si JWT_SECRET no está definido', { todo: 'pendiente de #23' }, () => {
  const result = loadConfig(undefined);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('config falla si JWT_SECRET tiene menos de 32 caracteres', { todo: 'pendiente de #23' }, () => {
  const result = loadConfig('corto');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('config arranca con un JWT_SECRET de al menos 32 caracteres', () => {
  const result = loadConfig('x'.repeat(40));
  assert.equal(result.status, 0, result.stderr);
});
