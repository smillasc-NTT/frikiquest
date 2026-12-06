require('dotenv').config();

// Sin un secreto fuerte, jwt.sign falla en la primera petición de login. Es mejor
// no arrancar. El mensaje no incluye el valor del secreto.
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET no está definido o tiene menos de 32 caracteres. Revisa las variables de entorno.');
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 3000,
  jwtSecret,
  jwtExpiry: process.env.JWT_EXPIRY || '7d',
  // En producción el frontend se sirve desde el mismo origen, así que sin CORS_ORIGIN
  // se desactiva CORS (false). En desarrollo se permite el frontend de Vite.
  corsOrigin: process.env.CORS_ORIGIN || (process.env.NODE_ENV === 'production' ? false : 'http://localhost:5173'),
  databasePath: process.env.DATABASE_PATH || './data/frikiquest.db',
  minPasswordLength: 8,
  maxNameLength: 100,
  // "Today" for daily logs and events is computed in this time zone.
  timezone: process.env.APP_TIMEZONE || 'Europe/Madrid',
  xpPerItem: 10,
  maxEventImageChars: 1400000, // ~1MB image as base64 data URL
};
