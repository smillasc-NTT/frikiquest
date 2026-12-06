// Entorno de pruebas: base SQLite temporal y secreto de prueba.
// Debe cargarse antes que cualquier módulo de src/, porque config.js lee el entorno al importarse.
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fq-test-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(dir, 'test.db');
process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters-long';
process.env.CORS_ORIGIN = '*';

let counter = 0;

// Cada petición usa una IP distinta (X-Forwarded-For) para que el límite de login
// de express-rate-limit no afecte a los tests entre sí.
function nextIp() {
  counter += 1;
  return `10.0.${Math.floor(counter / 250) % 250}.${counter % 250}`;
}

async function startServer() {
  const app = require('../src/index');
  const db = require('../src/db');
  await db.ready;
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    db,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function post(base, route, body) {
  return fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': nextIp() },
    body: JSON.stringify(body),
  });
}

module.exports = { startServer, post, nextIp };
