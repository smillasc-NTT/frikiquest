// XP mensual: el total, el ranking y el rango cuentan solo el mes en curso.
// El historial se conserva y la racha y los eventos no cambian.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, post, nextIp } = require('./helpers');
const helpers = require('../src/utils/helpers');

let server;
before(async () => { server = await startServer(); });
after(async () => { await server.close(); });

let counter = 0;
async function createUser() {
  counter += 1;
  const email = `mensual.${Date.now()}.${counter}@example.com`;
  const res = await post(server.base, '/api/auth/signup', { name: 'Mensual', email, password: 'password123' });
  assert.equal(res.status, 201);
  await server.db.run("UPDATE users SET status = 'approved' WHERE LOWER(email) = ?", [email]);
  const login = await post(server.base, '/api/auth/login', { email, password: 'password123' });
  assert.equal(login.status, 200);
  const body = await login.json();
  const header = login.headers.get('set-cookie') || '';
  return { id: body.user.id, cookie: header.match(/fq_session=[^;]*/)[0] };
}

function authed(path, cookie) {
  return fetch(server.base + path, {
    headers: { Cookie: cookie, 'X-Forwarded-For': nextIp() },
  });
}

// Fecha 'YYYY-MM-DD' del día `delta` respecto a hoy, en la zona horaria de la app.
const dayOffset = (delta) => helpers.addDays(helpers.getTodayDate(), delta);

// Un día del mes anterior (el 15), para que no dependa del día en que se ejecute el test.
function dayInPreviousMonth() {
  const [y, m] = helpers.getTodayDate().split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 10);
}

async function addLog(userId, date, xp) {
  await server.db.run(
    'INSERT INTO daily_logs (id, user_id, date, xp) VALUES (?, ?, ?, ?)',
    [helpers.generateId(), userId, date, xp]
  );
}

test('el total de XP en /me cuenta solo el mes en curso', async () => {
  const user = await createUser();
  await addLog(user.id, dayInPreviousMonth(), 500);
  await addLog(user.id, helpers.getTodayDate(), 30);

  const me = await (await authed('/api/auth/me', user.cookie)).json();
  assert.equal(me.totalScore, 30);
});

test('el rango en /me se calcula con la XP del mes', async () => {
  const user = await createUser();
  // 1200 XP del mes anterior daría rango Oro; el mes en curso solo tiene 50 (Novato).
  await addLog(user.id, dayInPreviousMonth(), 1200);
  await addLog(user.id, helpers.getTodayDate(), 50);

  const me = await (await authed('/api/auth/me', user.cookie)).json();
  assert.equal(me.rank.name, 'Novato');
});

test('el total de XP en /api/users/:id/stats cuenta solo el mes en curso', async () => {
  const user = await createUser();
  await addLog(user.id, dayInPreviousMonth(), 400);
  await addLog(user.id, helpers.getTodayDate(), 20);

  const stats = await (await authed(`/api/users/${user.id}/stats`, user.cookie)).json();
  assert.equal(stats.totalScore, 20);
});

test('la racha sigue contando los días del mes anterior', async () => {
  const user = await createUser();
  // Tres días seguidos terminados ayer y anteayer, sin registro hoy: la racha es 3.
  await addLog(user.id, dayOffset(-1), 10);
  await addLog(user.id, dayOffset(-2), 10);
  await addLog(user.id, dayOffset(-3), 10);

  const me = await (await authed('/api/auth/me', user.cookie)).json();
  assert.equal(me.streak, 3);
});

test('el historial de días anteriores no se borra', async () => {
  const user = await createUser();
  await addLog(user.id, dayInPreviousMonth(), 500);

  const count = await server.db.get('SELECT COUNT(*) AS n FROM daily_logs WHERE user_id = ?', [user.id]);
  assert.equal(count.n, 1);
});
