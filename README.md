# FrikiQuest

App de hábitos diarios gamificada. Cada usuario marca cada día sus tres misiones (entreno, pasos y nutrición) para ganar XP. Durante los eventos, cada misión completada daña al villano de turno, y el ranking muestra quién lo está derrotando.

## Stack

- **Backend:** Node.js 22, Express, SQLite (`sqlite3`), JWT, bcrypt, Helmet y express-rate-limit.
- **Frontend:** React 18 y Vite.
- **Producción:** Azure App Service. El backend sirve también el frontend compilado desde `backend/public`.

## Estructura

```
backend/
  src/        API (rutas, controladores, middleware, base de datos)
  test/       Tests con node:test
  seed.js     Datos de demo
frontend/
  src/        Aplicación React (páginas, componentes, servicios)
.github/workflows/
  ci.yml      En cada PR a main: instala en node:22-bookworm, ejecuta lint y tests del backend (incluye auditoría de producción) y compila el frontend
  deploy.yml  En cada push a main: compila, despliega en Azure y comprueba /health
```

## Puesta en marcha en local

Requisitos: Node.js 22 o superior.

1. Backend:

   ```powershell
   cd backend
   npm install
   copy .env.example .env
   ```

   Edita `.env` y pon un `JWT_SECRET` de al menos 32 caracteres. Sin él, el backend no arranca.

2. Frontend, en otra terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Por defecto el frontend llama a `http://localhost:3000`. Puedes cambiarlo con `VITE_API_URL` en `frontend/.env`.

3. Arranca el backend con `npm run dev` dentro de `backend/`. Escucha en el puerto 3000 y crea la base de datos en `backend/data/` la primera vez.

4. Datos de demo (opcional): `npm run seed` dentro de `backend/`. Crea 5 usuarios, de los que el primero es administrador, y un evento activo de 7 días. **No lo ejecutes contra la base de datos de producción.**

## Variables de entorno (backend)

| Variable | Obligatoria | Descripción |
|---|---|---|
| `JWT_SECRET` | Sí | Al menos 32 caracteres. El backend no arranca sin él. |
| `NODE_ENV` | No | `production` en Azure. |
| `PORT` | No | Puerto de escucha. Por defecto 3000. |
| `JWT_EXPIRY` | No | Duración de la sesión (token y cookie). Por defecto `7d`. |
| `CORS_ORIGIN` | No | Origen permitido para CORS. En producción, sin definir, CORS queda desactivado porque el frontend va en el mismo origen. En desarrollo, por defecto `http://localhost:5173`. |
| `DATABASE_PATH` | No | Ruta del fichero SQLite. Por defecto `./data/frikiquest.db`. |
| `APP_TIMEZONE` | No | Zona horaria para "hoy" en logs y eventos. Por defecto `Europe/Madrid`. |

## Tests

```powershell
cd backend
npm test
```

Los tests usan una base SQLite temporal y no necesitan el backend en marcha. Para el lint, `npm run lint`. El CI ejecuta lint y tests en cada PR a `main`.

## API

Todas las rutas van bajo `/api`. Salvo las indicadas, requieren la cookie de sesión `fq_session` que el login fija. Los clientes que no son el navegador pueden usar la cabecera `Authorization: Bearer <token>`.

- **Auth:** `POST /auth/signup`, `POST /auth/login` (con límite de intentos), `POST /auth/logout`, `GET /auth/me`.
- **Registros diarios:** `GET /logs/today`, `POST /logs/today`.
- **Eventos:** `GET /events/active`, `GET /events/:id/image`, y las rutas de administración `GET/POST /events`, `PUT/DELETE /events/:id`.
- **Ranking:** `GET /leaderboard/daily`, `GET /leaderboard/monthly`.
- **Usuarios:** `GET /users/:id/stats`, `PUT /users/:id/avatar`, `PUT /users/:id/password`, `DELETE /users/:id`.
- **Administración:** `GET /admin/users`, `PUT /admin/users/:id/approve`, `PUT /admin/users/:id/role`, `DELETE /admin/users/:id`, `GET/DELETE /admin/users/:id/logs/:date`.
- **Salud:** `GET /health`.

Un usuario nuevo queda en estado `pending` hasta que un administrador lo aprueba.

## Despliegue

Cada push a `main` lanza el workflow `deploy.yml`: compila el frontend, copia el resultado a `backend/public`, despliega en Azure App Service y comprueba `/health`. Los cambios entran en producción al fusionar en `main`, así que conviene revisar la PR antes.

Notas para el despliegue:
- El runtime de Azure es Node 22 LTS sobre una glibc antigua (bookworm, glibc 2.36). Las dependencias nativas, como `sqlite3`, deben funcionar ahí. CI y despliegue compilan dentro de `node:22-bookworm` para coincidir con ese entorno; el runner de Ubuntu tiene una glibc más nueva y no lo detectaría.
- Tras cambiar configuración en Azure, puede hacer falta reiniciar la app para que tome efecto.

## Documentación antigua

`FRIKIQUEST_FULL_STACK_PROMPT.md` y `FrikiQuest_Claude_Code_Setup.md` son notas de la fase inicial del proyecto. Describen rutas (`challenges`, `results`) que ya no existen, así que no son una referencia fiable.
