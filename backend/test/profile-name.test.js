// Cambio de nombre de usuario desde el perfil (#35).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, post, nextIp } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

let counter = 0;
async function createUser() {
  counter += 1;
  const email = `nombre.${Date.now()}.${counter}@example.com`;
  const res = await post(server.base, '/api/auth/signup', { name: 'Nombre Original', email, password: 'password123' });
  assert.equal(res.status, 201);
  await server.db.run("UPDATE users SET status = 'approved' WHERE LOWER(email) = ?", [email]);
  const login = await post(server.base, '/api/auth/login', { email, password: 'password123' });
  assert.equal(login.status, 200);
  const body = await login.json();
  const header = login.headers.get('set-cookie') || '';
  return { id: body.user.id, cookie: header.match(/fq_session=[^;]*/)[0] };
}

function authed(path, cookie, options = {}) {
  return fetch(server.base + path, {
    ...options,
    method: options.method || 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Forwarded-For': nextIp() },
  });
}

function renameRequest(id, cookie, name) {
  return authed(`/api/users/${id}/name`, cookie, { body: JSON.stringify({ name }) });
}

test('el usuario cambia su nombre y recibe el usuario actualizado', async () => {
  const user = await createUser();
  const res = await renameRequest(user.id, user.cookie, 'Nuevo Nombre');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.user.id, user.id);
  assert.equal(body.user.name, 'Nuevo Nombre');
});

test('el nombre nuevo se refleja en /api/auth/me sin volver a iniciar sesión', async () => {
  const user = await createUser();
  await renameRequest(user.id, user.cookie, 'Otro Nombre');
  const me = await authed('/api/auth/me', user.cookie, { method: 'GET' });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).name, 'Otro Nombre');
});

test('el cambio de nombre no cierra la sesión', async () => {
  const user = await createUser();
  const res = await renameRequest(user.id, user.cookie, 'Sigue Activa');
  assert.equal(res.status, 200);
  const me = await authed('/api/auth/me', user.cookie, { method: 'GET' });
  assert.equal(me.status, 200);
});

test('el nombre se guarda sin espacios sobrantes', async () => {
  const user = await createUser();
  const res = await renameRequest(user.id, user.cookie, '   Ana   ');
  assert.equal((await res.json()).user.name, 'Ana');
});

test('un nombre vacío o solo con espacios devuelve 400', async () => {
  const user = await createUser();
  for (const name of ['', '   ']) {
    const res = await renameRequest(user.id, user.cookie, name);
    assert.equal(res.status, 400, `debe rechazar ${JSON.stringify(name)}`);
  }
});

test('un nombre sin valor o que no es texto devuelve 400', async () => {
  const user = await createUser();
  const missing = await authed(`/api/users/${user.id}/name`, user.cookie, { body: JSON.stringify({}) });
  assert.equal(missing.status, 400);
  const numeric = await renameRequest(user.id, user.cookie, 12345);
  assert.equal(numeric.status, 400);
});

test('un nombre de más de 100 caracteres devuelve 400', async () => {
  const user = await createUser();
  const res = await renameRequest(user.id, user.cookie, 'a'.repeat(101));
  assert.equal(res.status, 400);
});

test('un nombre de 100 caracteres se acepta', async () => {
  const user = await createUser();
  const res = await renameRequest(user.id, user.cookie, 'a'.repeat(100));
  assert.equal(res.status, 200);
});

test('sin sesión no se puede cambiar el nombre', async () => {
  const user = await createUser();
  const res = await fetch(`${server.base}/api/users/${user.id}/name`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': nextIp() },
    body: JSON.stringify({ name: 'Intruso' }),
  });
  assert.equal(res.status, 401);
});

test('un usuario no puede cambiar el nombre de otro', async () => {
  const owner = await createUser();
  const other = await createUser();
  const res = await renameRequest(owner.id, other.cookie, 'Robado');
  assert.equal(res.status, 403);

  const me = await authed('/api/auth/me', owner.cookie, { method: 'GET' });
  assert.equal((await me.json()).name, 'Nombre Original');
});
