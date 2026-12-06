// Reset de contraseña por un administrador: contraseña temporal, cambio obligatorio
// y cierre de las sesiones anteriores.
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

// Crea una cuenta aprobada; con admin=true la promociona a administrador en la base de datos.
async function createUser({ admin = false, password = 'password123' } = {}) {
  const email = uniqueEmail(admin ? 'admin' : 'usuario');
  const res = await post(server.base, '/api/auth/signup', { name: 'Persona', email, password });
  assert.equal(res.status, 201);
  await server.db.run("UPDATE users SET status = 'approved'" + (admin ? ", role = 'admin'" : '') + ' WHERE LOWER(email) = ?', [email]);
  const login = await post(server.base, '/api/auth/login', { email, password });
  assert.equal(login.status, 200);
  const body = await login.json();
  return { email, id: body.user.id, cookie: sessionCookieFrom(login) };
}

function sessionCookieFrom(res) {
  const header = res.headers.get('set-cookie') || '';
  const match = header.match(/fq_session=[^;]*/);
  return match ? match[0] : null;
}

function authed(path, cookie, options = {}) {
  return fetch(server.base + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Forwarded-For': nextIp(), ...options.headers },
  });
}

test('el admin reset devuelve una contraseña temporal que sirve para entrar', async () => {
  const admin = await createUser({ admin: true });
  const target = await createUser();

  const reset = await authed(`/api/admin/users/${target.id}/password-reset`, admin.cookie, { method: 'PUT' });
  assert.equal(reset.status, 200);
  const { temporaryPassword } = await reset.json();
  assert.equal(typeof temporaryPassword, 'string');
  assert.ok(temporaryPassword.length >= 12, 'la contraseña temporal debe tener al menos 12 caracteres');

  const login = await post(server.base, '/api/auth/login', { email: target.email, password: temporaryPassword });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.mustChangePassword, true);
});

test('la contraseña anterior deja de funcionar tras el reset', async () => {
  const admin = await createUser({ admin: true });
  const target = await createUser();
  await authed(`/api/admin/users/${target.id}/password-reset`, admin.cookie, { method: 'PUT' });

  const login = await post(server.base, '/api/auth/login', { email: target.email, password: 'password123' });
  assert.equal(login.status, 401);
});

test('el reset cierra las sesiones anteriores del usuario', async () => {
  const admin = await createUser({ admin: true });
  const target = await createUser();
  const before = await authed('/api/auth/me', target.cookie);
  assert.equal(before.status, 200);

  await authed(`/api/admin/users/${target.id}/password-reset`, admin.cookie, { method: 'PUT' });

  const after = await authed('/api/auth/me', target.cookie);
  assert.equal(after.status, 401);
});

test('un usuario que no es admin no puede hacer reset', async () => {
  const user = await createUser();
  const target = await createUser();
  const res = await authed(`/api/admin/users/${target.id}/password-reset`, user.cookie, { method: 'PUT' });
  assert.equal(res.status, 403);
});

test('un admin no puede resetear su propia contraseña desde el panel', async () => {
  const admin = await createUser({ admin: true });
  const res = await authed(`/api/admin/users/${admin.id}/password-reset`, admin.cookie, { method: 'PUT' });
  assert.equal(res.status, 400);
});

test('reset de un usuario inexistente devuelve 404', async () => {
  const admin = await createUser({ admin: true });
  const res = await authed('/api/admin/users/no-existe/password-reset', admin.cookie, { method: 'PUT' });
  assert.equal(res.status, 404);
});

test('cambiar la contraseña temporal quita la obligación y deja la sesión activa', async () => {
  const admin = await createUser({ admin: true });
  const target = await createUser();
  const reset = await authed(`/api/admin/users/${target.id}/password-reset`, admin.cookie, { method: 'PUT' });
  const { temporaryPassword } = await reset.json();

  const login = await post(server.base, '/api/auth/login', { email: target.email, password: temporaryPassword });
  const cookie = sessionCookieFrom(login);

  const change = await authed(`/api/users/${target.id}/password`, cookie, {
    method: 'PUT',
    body: JSON.stringify({ currentPassword: temporaryPassword, newPassword: 'nueva-clave-123' }),
  });
  assert.equal(change.status, 200);
  // La sesión que hizo el cambio sigue válida: el servidor emite una nueva cookie.
  const newCookie = sessionCookieFrom(change);
  assert.ok(newCookie, 'el cambio debe devolver una cookie de sesión nueva');
  const me = await authed('/api/auth/me', newCookie);
  assert.equal(me.status, 200);

  const relogin = await post(server.base, '/api/auth/login', { email: target.email, password: 'nueva-clave-123' });
  assert.equal((await relogin.json()).user.mustChangePassword, false);
});
