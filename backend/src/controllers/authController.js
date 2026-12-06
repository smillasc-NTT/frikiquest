const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const validators = require('../utils/validators');
const helpers = require('../utils/helpers');

// Hash ficticio para que el login tarde lo mismo tanto si el email existe como si no.
// Sin esto, la respuesta más rápida revela qué emails están registrados.
const DUMMY_HASH = bcrypt.hashSync("frikiquest-dummy-password", 10);

// Emails se guardan y comparan en minúsculas. Las cuentas antiguas pueden tener
// mayúsculas, por eso las búsquedas usan LOWER(email) además de normalizar la entrada.
const normalizeEmail = (email) => String(email).trim().toLowerCase();

const { SESSION_COOKIE } = require('../middleware/auth');

// HttpOnly: el JavaScript de la página no puede leer el token (#15).
// SameSite=Strict: el navegador no lo envía en peticiones originadas desde otros sitios.
const sessionCookieBase = {
  httpOnly: true,
  sameSite: 'strict',
  secure: config.nodeEnv === 'production',
  path: '/',
};
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const authController = {
  signup: async (req, res, next) => {
    try {
      const { name, password } = req.body;
      if (!validators.isValidName(name)) return res.status(400).json({ error: 'Invalid name', code: 'VALIDATION_ERROR' });
      if (!validators.isValidEmail(req.body.email)) return res.status(400).json({ error: 'Invalid email', code: 'VALIDATION_ERROR' });
      if (!validators.isValidPassword(password)) return res.status(400).json({ error: 'Password too short', code: 'VALIDATION_ERROR' });
      const email = normalizeEmail(req.body.email);

      const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = ?', [email]);
      if (existing) return res.status(400).json({ error: 'Email already exists', code: 'EMAIL_EXISTS' });

      const passwordHash = await bcrypt.hash(password, 10);
      const userId = helpers.generateId();

      await db.run('INSERT INTO users (id, name, email, password_hash, status) VALUES (?, ?, ?, ?, \'pending\')', [userId, name, email, passwordHash]);

      res.status(201).json({ message: 'Cuenta creada. Un administrador debe aprobar tu acceso antes de que puedas iniciar sesión.', pending: true });
    } catch (err) {
      next(err);
    }
  },

  login: async (req, res, next) => {
    try {
      const { password } = req.body;
      if (!req.body.email || !password) return res.status(400).json({ error: 'Missing fields', code: 'VALIDATION_ERROR' });
      const email = normalizeEmail(req.body.email);

      const user = await db.get('SELECT id, name, email, password_hash, role, status FROM users WHERE LOWER(email) = ?', [email]);
      if (!user) {
        await bcrypt.compare(password, DUMMY_HASH);
        return res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
      }

      const isValid = await bcrypt.compare(password, user.password_hash);
      if (!isValid) return res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });

      if (user.status === 'pending') {
        return res.status(403).json({ error: 'Tu cuenta está pendiente de aprobación por un administrador', code: 'PENDING_APPROVAL' });
      }

      const token = jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiry });
      res.cookie(SESSION_COOKIE, token, { ...sessionCookieBase, maxAge: SESSION_MAX_AGE_MS });
      res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.created_at } });
    } catch (err) {
      next(err);
    }
  },

  logout: (req, res) => {
    // Sin maxAge: Express lo combina con las opciones y la cookie no caducaría.
    res.clearCookie(SESSION_COOKIE, sessionCookieBase);
    res.status(204).end();
  },

  getMe: async (req, res, next) => {
    try {
      const userId = req.user.sub;
      const user = await db.get('SELECT id, name, email, created_at, avatar_url, role FROM users WHERE id = ?', [userId]);
      if (!user) return res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });

      const totals = await db.get('SELECT COALESCE(SUM(xp), 0) AS total FROM daily_logs WHERE user_id = ?', [userId]);
      const totalScore = totals.total;

      const today = helpers.getTodayDate();
      const recentLogs = await db.all(
        'SELECT date, xp FROM daily_logs WHERE user_id = ? AND date >= ? ORDER BY date DESC',
        [userId, helpers.addDays(today, -400)]
      );
      const streak = helpers.calculateStreak(recentLogs, today);
      const rank = helpers.getRank(totalScore);

      res.json({
        id: user.id, name: user.name, email: user.email, role: user.role,
        createdAt: user.created_at, avatarUrl: user.avatar_url || null,
        totalScore, streak, rank
      });
    } catch (err) {
      next(err);
    }
  }
};

module.exports = authController;
