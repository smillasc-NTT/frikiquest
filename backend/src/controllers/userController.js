const bcrypt = require('bcryptjs');
const db = require('../db');
const validators = require('../utils/validators');
const helpers = require('../utils/helpers');
const { issueSession } = require('../utils/session');

const userController = {
  getUserStats: async (req, res, next) => {
    try {
      const userId = req.params.id;
      const user = await db.get('SELECT id, name FROM users WHERE id = ?', [userId]);
      if (!user) return res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });

      // La XP se reinicia cada mes; los días registrados son el histórico completo.
      const month = helpers.getMonthRange();
      const stats = await db.get(
        'SELECT COALESCE(SUM(CASE WHEN date BETWEEN ? AND ? THEN xp ELSE 0 END), 0) AS total, COUNT(*) AS days FROM daily_logs WHERE user_id = ?',
        [month.start, month.end, userId]
      );
      res.json({ userId: user.id, name: user.name, totalScore: stats.total, daysLogged: stats.days });
    } catch (err) {
      next(err);
    }
  },

  updatePassword: async (req, res, next) => {
    try {
      const userId = req.user.sub;
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Missing fields', code: 'VALIDATION_ERROR' });
      if (!validators.isValidPassword(newPassword)) return res.status(400).json({ error: 'Password too short', code: 'VALIDATION_ERROR' });

      const user = await db.get('SELECT id, name, email, role, password_hash, session_version FROM users WHERE id = ?', [userId]);
      if (!user) return res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });

      const isValid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isValid) return res.status(401).json({ error: 'Incorrect password', code: 'INVALID_PASSWORD' });

      const newHash = await bcrypt.hash(newPassword, 10);
      // Sube session_version (revoca las demás sesiones) y quita la obligación de cambiar la contraseña.
      const nextVersion = user.session_version + 1;
      await db.run(
        'UPDATE users SET password_hash = ?, must_change_password = 0, session_version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [newHash, nextVersion, userId]
      );
      // Esta sesión se reemite para que el cambio no la cierre a ella también.
      issueSession(res, { ...user, session_version: nextVersion });

      res.json({ message: 'Password updated' });
    } catch (err) {
      next(err);
    }
  },

  // Cambia el nombre visible del propio usuario (#35). No toca la sesión: el nombre
  // se lee de la base de datos en /me, así que no hace falta reemitir la cookie.
  updateName: async (req, res, next) => {
    try {
      const userId = req.user.sub;
      if (req.params.id !== userId) return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      const { name } = req.body;
      if (typeof name !== 'string' || !validators.isValidName(name)) {
        return res.status(400).json({ error: 'Invalid name', code: 'VALIDATION_ERROR' });
      }
      const trimmed = name.trim();

      const user = await db.get('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user) return res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });

      await db.run('UPDATE users SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [trimmed, userId]);
      res.json({ user: { id: userId, name: trimmed } });
    } catch (err) {
      next(err);
    }
  },

  updateAvatar: async (req, res, next) => {
    try {
      const userId = req.user.sub;
      const { avatarUrl } = req.body;
      if (!avatarUrl) return res.status(400).json({ error: 'Missing avatarUrl', code: 'VALIDATION_ERROR' });
      if (!avatarUrl.startsWith('data:image/')) return res.status(400).json({ error: 'Invalid image format', code: 'VALIDATION_ERROR' });
      // ~700KB base64 limit (≈500KB image)
      if (avatarUrl.length > 700000) return res.status(400).json({ error: 'Image too large (max ~500KB)', code: 'VALIDATION_ERROR' });

      await db.run('UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [avatarUrl, userId]);
      res.json({ avatarUrl });
    } catch (err) {
      next(err);
    }
  },

  deleteUser: async (req, res, next) => {
    try {
      const userId = req.user.sub;
      const user = await db.get('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user) return res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });

      // event_hits are kept on purpose so the villain doesn't heal.
      await db.run('DELETE FROM daily_logs WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM users WHERE id = ?', [userId]);

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
};

module.exports = userController;
