// #15: la sesión viaja en una cookie HttpOnly, no en un token que JavaScript pueda leer.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, post, nextIp } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

let counter = 0;
function uniqueEmail(prefix) {
  counter += 1;
  return `${prefix}.${Date.now()}.${counter}@example.com`;
}

async function createApprovedUser() {
  const email = uniqueEmail('cookie');
  const res = await post(server.base, '/api/auth/signup', { name: 'Cookie User', email, password: 'password123' });
  assert.equal(res.status, 201);
  await server.db.run("UPDATE users SET status = 'approved' WHERE LOWER(email) = ?", [email]);
  return email;
}

async function login(email) {
  return post(server.base, '/api/auth/login', { email, password: 'password123' });
}

// Devuelve el valor "nombre=valor" de la cookie de sesión a partir de la cabecera Set-Cookie.
function sessionCookieFrom(res) {
  const header = res.headers.get('set-cookie') || '';
  const match = header.match(/fq_session=[^;]*/);
  return match ? match[0] : null;
}

test('login fija la sesión en una cookie HttpOnly y SameSite=Strict', async () => {
  const email = await createApprovedUser();
  const res = await login(email);
  assert.equal(res.status, 200);
  const header = res.headers.get('set-cookie') || '';
  assert.match(header, /fq_session=/);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Strict/i);
});

test('login no devuelve el token en el cuerpo de la respuesta', async () => {
  const email = await createApprovedUser();
  const res = await login(email);
  const body = await res.json();
  assert.equal(body.token, undefined);
  assert.ok(body.user);
});

test('GET /api/auth/me funciona solo con la cookie de sesión', async () => {
  const email = await createApprovedUser();
  const cookie = sessionCookieFrom(await login(email));
  const res = await fetch(server.base + '/api/auth/me', {
    headers: { Cookie: cookie, 'X-Forwarded-For': nextIp() },
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).email, email);
});

test('GET /api/auth/me sin cookie ni cabecera devuelve 401', async () => {
  const res = await fetch(server.base + '/api/auth/me', { headers: { 'X-Forwarded-For': nextIp() } });
  assert.equal(res.status, 401);
});

test('logout borra la cookie de sesión', async () => {
  const email = await createApprovedUser();
  const cookie = sessionCookieFrom(await login(email));
  const logout = await fetch(server.base + '/api/auth/logout', {
    method: 'POST',
    headers: { Cookie: cookie, 'X-Forwarded-For': nextIp() },
  });
  assert.equal(logout.status, 204);
  const cleared = logout.headers.get('set-cookie') || '';
  assert.match(cleared, /fq_session=;/);
  assert.match(cleared, /Max-Age=0|Expires=Thu, 01 Jan 1970/);
});
