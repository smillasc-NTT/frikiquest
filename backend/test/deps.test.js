// #13: las dependencias de producción no deben tener vulnerabilidades altas ni críticas.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

test('npm audit de producción no reporta vulnerabilidades altas ni críticas', () => {
  const result = spawnSync('npm', ['audit', '--omit=dev', '--audit-level=high'], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
    shell: true,
    timeout: 120000,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
