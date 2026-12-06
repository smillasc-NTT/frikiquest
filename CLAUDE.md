# CLAUDE.md

Contexto para trabajar en FrikiQuest. El funcionamiento general está en [README.md](README.md).

## Flujo de trabajo

- **Todo cambio de código sigue SDD y TDD.** Primero el test que falla en la rama base, después el arreglo hasta que pase. Los tests del backend están en `backend/test/` y se ejecutan con `npm test` dentro de `backend/`.
- Cada cambio va en su rama, con una PR contra `main` y `Refs #N` o `Fixes #N` en el commit o la PR.
- Fusionar en `main` despliega en producción (Azure). Antes de fusionar hay que comprobar que el CI pasa y, si el cambio afecta al despliegue, comprobarlo después en producción.
- La protección de `main` exige que pase el check `build`, y no permite saltarla ni como administrador.

## Producción

- URL: `https://frikiquest-app.azurewebsites.net`
- Runtime: Node 20 sobre una glibc antigua. Las dependencias nativas deben compilar o funcionar ahí. Ver el incidente de `sqlite3` 6.0.1 en la PR #27 y su reversión en la #28: el CI pasó con Node 22 y producción quedó caída con 503.
- Tras cambios de configuración en Azure puede hacer falta reiniciar la app (`az webapp restart`), porque el despliegue no siempre reinicia el proceso.
- `JWT_SECRET` en Azure tiene 64 caracteres. No lo muestres ni lo registres.
- CORS está desactivado en producción salvo que `CORS_ORIGIN` esté definido. La CSP está activa y permite Google Fonts, DiceBear y `data:` para avatares y eventos.

## Estado de las issues

Cerradas: #12 (rate limit detrás del proxy, PR #21), #14 (CORS y CSP, PR #26), #16 (email sin distinguir mayúsculas, PR #22), #17 (tiempo de respuesta en login, PR #23), #20 (validar `JWT_SECRET`, PR #24).

Abiertas:
- **#13** dependencias vulnerables. Quedan vulnerabilidades altas en la cadena de `sqlite3` 5. Subir a `sqlite3` 6 rompe producción porque necesita GLIBC 2.38. Hace falta una versión compatible con Node 20 de Azure, o subir el runtime.
- **#15** JWT guardado en `localStorage`. Pendiente de decidir entre cookies `HttpOnly` o mantener el diseño actual. Cambia cómo funciona el login.
- **#18** README y CLAUDE.md. Hecho en esta PR.
- **#19** CI. Ya ejecuta `npm test`. Falta `npm audit` y lint. El `npm audit` no puede añadirse hasta resolver #13.

## Decisiones

- El backend exporta la app (`module.exports = app`) y solo escucha el puerto cuando se ejecuta directamente. Así los tests importan la app sin arrancar el servidor.
- Los tests usan `node:test` sin dependencias adicionales. Cada test se crea con su propia IP (`X-Forwarded-For`) para que el límite de login no afecte a otros tests.
- Los emails se guardan y comparan en minúsculas. Las búsquedas usan `LOWER(email)` para encontrar cuentas antiguas.
- En login, un email inexistente también ejecuta una comparación bcrypt contra un hash ficticio, para no revelar si el email existe por el tiempo de respuesta.

## Próximos pasos

1. Resolver #13 con una versión de `sqlite3` que funcione en el runtime de Azure, y probarla en un entorno con Node 20 antes de fusionar.
2. Decidir #15 y ejecutarla con tests que describan el nuevo comportamiento del login.
3. Completar #19 con `npm audit` (cuando #13 esté resuelta) y lint.
