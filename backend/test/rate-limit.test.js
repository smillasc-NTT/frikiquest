// #12: el límite de login es por cliente, no compartido por todos los usuarios detrás del proxy.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, post } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

test('12 intentos fallidos desde clientes distintos no se bloquean entre sí', async () => {
  const statuses = [];
  for (let i = 1; i <= 12; i++) {
    const res = await fetch(server.base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `203.0.113.${i}` },
      body: JSON.stringify({ email: `nadie${i}@example.com`, password: 'password123' }),
    });
    statuses.push(res.status);
  }
  assert.equal(statuses.includes(429), false, `estados: ${statuses.join(' ')}`);
});

test('un mismo cliente sí queda limitado tras 10 intentos', async () => {
  const statuses = [];
  for (let i = 1; i <= 11; i++) {
    const res = await fetch(server.base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.77' },
      body: JSON.stringify({ email: `repetido${i}@example.com`, password: 'password123' }),
    });
    statuses.push(res.status);
  }
  assert.equal(statuses[10], 429, `estados: ${statuses.join(' ')}`);
});
