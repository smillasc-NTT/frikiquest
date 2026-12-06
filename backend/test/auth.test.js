const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { startServer, post } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

let counter = 0;
function uniqueEmail(prefix) {
  counter += 1;
  return `${prefix}.${Date.now()}.${counter}@example.com`;
}

// El admin aprueba la cuenta directamente en la base de datos (el flujo real pasa por /api/admin).
async function signupAndApprove(email) {
  const res = await post(server.base, '/api/auth/signup', { name: 'Test User', email, password: 'password123' });
  assert.equal(res.status, 201, 'el registro debe devolver 201');
  // Se compara en minúsculas: tras el arreglo de #16 el email se guarda normalizado.
  await server.db.run("UPDATE users SET status = 'approved' WHERE LOWER(email) = ?", [email.toLowerCase()]);
}

test('login con email inexistente devuelve 401', async () => {
  const res = await post(server.base, '/api/auth/login', { email: uniqueEmail('nadie'), password: 'password123' });
  assert.equal(res.status, 401);
});

// #17: el tiempo de respuesta no debe revelar si el email existe.
test('login con email inexistente también compara la contraseña con bcrypt', { todo: 'pendiente de #22 y #23' }, async () => {
  const original = bcrypt.compare;
  let calls = 0;
  bcrypt.compare = (...args) => { calls += 1; return original(...args); };
  try {
    await post(server.base, '/api/auth/login', { email: uniqueEmail('nadie'), password: 'password123' });
  } finally {
    bcrypt.compare = original;
  }
  assert.equal(calls, 1);
});

// #16: el email no distingue mayúsculas al registrarse ni al entrar.
test('login acepta el email con otra capitalización', { todo: 'pendiente de #22 y #23' }, async () => {
  const email = uniqueEmail('Mayus');
  await signupAndApprove(email);
  const res = await post(server.base, '/api/auth/login', { email: email.toUpperCase(), password: 'password123' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.token);
});

test('registro con el mismo email en otra capitalización devuelve EMAIL_EXISTS', { todo: 'pendiente de #22 y #23' }, async () => {
  const email = uniqueEmail('Dup');
  await signupAndApprove(email);
  const res = await post(server.base, '/api/auth/signup', { name: 'Otro', email: email.toUpperCase(), password: 'password123' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, 'EMAIL_EXISTS');
});
