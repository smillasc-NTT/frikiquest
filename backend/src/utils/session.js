const jwt = require('jsonwebtoken');
const config = require('../config');

// La sesión va en una cookie HttpOnly (#15).
const SESSION_COOKIE = 'fq_session';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// HttpOnly: el JavaScript de la página no puede leer el token.
// SameSite=Strict: el navegador no lo envía en peticiones originadas desde otros sitios.
const cookieBase = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: config.nodeEnv === 'production',
  path: '/',
});

// `sv` (session version) se compara con users.session_version: al cambiar o resetear
// la contraseña el contador sube y todas las sesiones anteriores dejan de valer.
const issueSession = (res, user) => {
  const token = jwt.sign(
    { sub: user.id, name: user.name, email: user.email, role: user.role, sv: user.session_version || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtExpiry }
  );
  res.cookie(SESSION_COOKIE, token, { ...cookieBase(), maxAge: SESSION_MAX_AGE_MS });
};

const clearSession = (res) => {
  // Sin maxAge: Express lo combina con las opciones y la cookie no caducaría.
  res.clearCookie(SESSION_COOKIE, cookieBase());
};

module.exports = { SESSION_COOKIE, issueSession, clearSession };
